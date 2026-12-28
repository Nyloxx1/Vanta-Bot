import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import {
  createLfgPost,
  getLfgPosts,
  getLfgPost,
  joinLfgPost,
  leaveLfgPost,
  closeLfgPost,
  setLfgPostMessage,
  getGuildSettings,
  updateGuildSettings,
} from '../lib/store.js';
import { validateLfgPost } from '../lib/lfg.js';

export const data = new SlashCommandBuilder()
  .setName('lfg')
  .setDescription('Find players and organize a gaming group.')
  .addSubcommand(s => s.setName('create').setDescription('Create and publish a group listing.').addStringOption(o => o.setName('game').setDescription('Game name').setRequired(true).setMaxLength(40)).addStringOption(o => o.setName('title').setDescription('What are you looking to play?').setRequired(true).setMaxLength(80)).addIntegerOption(o => o.setName('slots').setDescription('Total players including you').setRequired(true).setMinValue(2).setMaxValue(20))
    .addStringOption(o => o.setName('platform').setDescription('Platform').addChoices({ name: 'PC', value: 'PC' }, { name: 'PlayStation', value: 'PlayStation' }, { name: 'Xbox', value: 'Xbox' }, { name: 'Nintendo Switch', value: 'Switch' }, { name: 'Crossplay', value: 'Crossplay' }))
    .addStringOption(o => o.setName('region').setDescription('Region, e.g. EU, NA, OCE').setMaxLength(30))
    .addStringOption(o => o.setName('rank').setDescription('Rank or skill level').setMaxLength(40))
    .addStringOption(o => o.setName('tags').setDescription('Comma-separated tags').setMaxLength(80))
    .addStringOption(o => o.setName('expires').setDescription('How long the listing stays open').addChoices({ name: '30 minutes', value: '30m' }, { name: '1 hour', value: '1h' }, { name: '2 hours', value: '2h' }, { name: '6 hours', value: '6h' }, { name: '24 hours', value: '24h' }))
    .addStringOption(o => o.setName('details').setDescription('Extra details or requirements').setMaxLength(300)))
  .addSubcommand(s => s.setName('configure').setDescription('Set the channel where LFG posts are published.').addChannelOption(o => o.setName('channel').setDescription('The LFG text channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(s => s.setName('list').setDescription('Show open gaming groups.'))
  .addSubcommand(s => s.setName('join').setDescription('Join a gaming group.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)))
  .addSubcommand(s => s.setName('leave').setDescription('Leave a gaming group.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)))
  .addSubcommand(s => s.setName('close').setDescription('Close a group you created.').addStringOption(o => o.setName('id').setDescription('LFG ID').setRequired(true).setMaxLength(12)));

function buildLfgEmbed(post) {
  const full = post.players.length >= post.slots;
  const closed = post.status !== 'open';
  const status = closed ? 'Closed' : full ? 'Full' : 'Open';
  return new EmbedBuilder()
    .setColor(closed ? 0x747F8D : full ? 0xE0A12B : 0x9B6DFF)
    .setTitle('🎮 ' + post.game + ' — ' + post.title)
    .setDescription(post.details || 'No additional details provided.')
    .addFields(
      { name: 'Platform', value: post.platform || 'Any', inline: true },
      { name: 'Region', value: post.region || 'Any', inline: true },
      { name: 'Rank', value: post.rank || 'Any', inline: true },
      ...(post.tags?.length ? [{ name: 'Tags', value: post.tags.join(', '), inline: false }] : []),
    )
    .addFields(
      { name: 'Host', value: '<@' + post.ownerId + '>', inline: true },
      { name: 'Players', value: post.players.length + '/' + post.slots, inline: true },
      { name: 'Status', value: status, inline: true },
      { name: 'Group ID', value: '`' + post.id + '`', inline: true },
      { name: 'Joined players', value: post.players.map(id => '<@' + id + '>').join('\n').slice(0, 1024) || 'No players yet.' },
    )
    .setFooter({ text: 'VANTA LFG • Expires ' + (post.expiresAt ? new Date(post.expiresAt).toLocaleString() : 'never') });
}

function buildLfgComponents(post) {
  const closed = post.status !== 'open';
  const full = post.players.length >= post.slots;
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vanta:lfg:join:' + post.id).setLabel('Join Group').setEmoji('🎮').setStyle(ButtonStyle.Success).setDisabled(closed || full),
    new ButtonBuilder().setCustomId('vanta:lfg:leave:' + post.id).setLabel('Leave Group').setEmoji('🚪').setStyle(ButtonStyle.Secondary).setDisabled(closed),
    new ButtonBuilder().setCustomId('vanta:lfg:close:' + post.id).setLabel('Close Group').setEmoji('🔒').setStyle(ButtonStyle.Danger).setDisabled(closed),
  )];
}

async function syncLfgMessage(guild, post) {
  if (!post.channelId || !post.messageId) return false;
  const channel = await guild.channels.fetch(post.channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.messages) return false;
  const message = await channel.messages.fetch(post.messageId).catch(() => null);
  if (!message) return false;
  await message.edit({ embeds: [buildLfgEmbed(post)], components: buildLfgComponents(post) }).catch(() => null);
  return true;
}

async function notifyHost(client, post, joiningUser) {
  if (post.ownerId === joiningUser.id) return true;
  try {
    const host = await client.users.fetch(post.ownerId);
    await host.send({
      content: '🎮 **Someone joined your LFG group!**\n' +
        'Game: **' + post.game + '**\n' +
        'Group: **' + post.title + '** (' + post.id + ')\n' +
        'Player: ' + joiningUser + '\n' +
        'Players: **' + post.players.length + '/' + post.slots + '**',
      allowedMentions: { users: [joiningUser.id] },
    });
    return true;
  } catch {
    return false;
  }
}

function lfgError(error) {
  return ({
    closed: 'That group is closed.',
    full: 'That group is full.',
    'already-joined': 'You are already in that group.',
    'not-found': 'Group not found.',
    'not-joined': 'You are not in that group.',
    'not-owner': 'Only the host can close this group.',
    expired: 'That group listing has expired.',
  })[error] || 'Could not complete that LFG action.';
}

export async function execute(interaction, client) {
  if (!interaction.guild) return interaction.reply({ content: 'Gaming groups only work inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();

  if (sub === 'configure') {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && interaction.guild.ownerId !== interaction.user.id) {
      return interaction.reply({ content: 'You need **Manage Server** permission to configure the LFG channel.', ephemeral: true });
    }
    const channel = interaction.options.getChannel('channel');
    const permissions = channel.permissionsFor(interaction.guild.members.me);
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return interaction.reply({ content: 'I need **View Channel**, **Send Messages** and **Embed Links** in that channel.', ephemeral: true });
    }
    await updateGuildSettings(interaction.guildId, { lfgChannelId: channel.id });
    return interaction.reply({ content: '✅ LFG posts will now be published in ' + channel + '.', ephemeral: true });
  }

  if (sub === 'create') {
    const settings = getGuildSettings(interaction.guildId);
    if (!settings.lfgChannelId) return interaction.reply({ content: 'The LFG channel has not been configured. An administrator can set it with **/lfg configure**.', ephemeral: true });
    const channel = await interaction.guild.channels.fetch(settings.lfgChannelId).catch(() => null);
    if (!channel?.isTextBased() || !channel.messages) {
      return interaction.reply({ content: 'The configured LFG channel no longer exists. Please run **/lfg configure** again.', ephemeral: true });
    }
    const game = interaction.options.getString('game').trim();
    const title = interaction.options.getString('title').trim();
    const slots = interaction.options.getInteger('slots');
    const details = interaction.options.getString('details')?.trim() || '';
    const platform = interaction.options.getString('platform');
    const region = interaction.options.getString('region')?.trim() || '';
    const rank = interaction.options.getString('rank')?.trim() || '';
    const tags = (interaction.options.getString('tags') || '').split(',').map(tag => tag.trim()).filter(Boolean).slice(0, 5);
    const expiry = interaction.options.getString('expires') || '2h';
    const expiryMs = { '30m': 30 * 60_000, '1h': 60 * 60_000, '2h': 2 * 60 * 60_000, '6h': 6 * 60 * 60_000, '24h': 24 * 60 * 60_000 }[expiry];
    if (!validateLfgPost(game, title, slots)) return interaction.reply({ content: 'Check the game, title and player count.', ephemeral: true });
    const active = getLfgPosts(interaction.guildId).filter(post => post.ownerId === interaction.user.id);
    if (active.length >= 3) return interaction.reply({ content: 'You can have up to three open group listings at once.', ephemeral: true });

    await interaction.deferReply({ ephemeral: true });
    const post = await createLfgPost({ guildId: interaction.guildId, ownerId: interaction.user.id, game, title, details, slots, channelId: channel.id, platform, region, rank, tags, expiresAt: Date.now() + expiryMs });
    let message;
    try {
      message = await channel.send({ embeds: [buildLfgEmbed(post)], components: buildLfgComponents(post), allowedMentions: { parse: [] } });
      await setLfgPostMessage(interaction.guildId, post.id, channel.id, message.id);
    } catch (error) {
      await closeLfgPost(interaction.guildId, post.id, interaction.user.id);
      return interaction.editReply({ content: 'I could not publish the LFG post. Check my channel permissions and try again.' });
    }
    return interaction.editReply({ content: '✅ Your group **' + post.id + '** has been posted in ' + channel + '.\n[Jump to your LFG post](' + message.url + ')' });
  }

  if (sub === 'list') {
    const posts = getLfgPosts(interaction.guildId).slice(-10).reverse();
    if (!posts.length) return interaction.reply({ content: 'No open gaming groups right now. Create one with /lfg create.', ephemeral: true });
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('Open gaming groups')
      .setDescription(posts.map(post => '**' + post.id + ' • ' + post.game + '**\n' + post.title + '\nHost: <@' + post.ownerId + '> • Players: ' + post.players.length + '/' + post.slots + (post.details ? '\n' + post.details : '')).join('\n\n'))
      .setFooter({ text: 'Join using the button on the published post or /lfg join' });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  const id = interaction.options.getString('id').trim().toUpperCase();
  const post = getLfgPost(interaction.guildId, id);
  if (!post) return interaction.reply({ content: 'I could not find that group in this server.', ephemeral: true });

  if (sub === 'join') {
    await interaction.deferReply({ ephemeral: true });
    const result = await joinLfgPost(interaction.guildId, id, interaction.user.id);
    if (result.error) { if (result.post) await syncLfgMessage(interaction.guild, result.post); return interaction.editReply({ content: lfgError(result.error) }); }
    await syncLfgMessage(interaction.guild, result.post);
    const notified = await notifyHost(client, result.post, interaction.user);
    return interaction.editReply({ content: '✅ You joined **' + id + '** (' + result.post.players.length + '/' + result.post.slots + ' players).' + (notified ? ' The host has been notified by DM.' : ' I could not DM the host; they may have DMs disabled.') });
  }

  if (sub === 'leave') {
    await interaction.deferReply({ ephemeral: true });
    const result = await leaveLfgPost(interaction.guildId, id, interaction.user.id);
    if (result.error) return interaction.editReply({ content: lfgError(result.error) });
    await syncLfgMessage(interaction.guild, result.post);
    return interaction.editReply({ content: result.post.status === 'closed' ? 'The group was closed because its host left.' : 'You left **' + id + '**.' });
  }

  await interaction.deferReply({ ephemeral: true });
  const result = await closeLfgPost(interaction.guildId, id, interaction.user.id);
  if (result.error) return interaction.editReply({ content: lfgError(result.error) });
  await syncLfgMessage(interaction.guild, result.post);
  return interaction.editReply({ content: 'Closed gaming group **' + id + '**.' });
}

export async function handleComponent(interaction, client) {
  if (!interaction.guild) return interaction.reply({ content: 'LFG buttons only work inside a server.', ephemeral: true });
  const [, command, action, rawId] = interaction.customId.split(':');
  if (command !== 'lfg' || !['join', 'leave', 'close'].includes(action) || !rawId) {
    return interaction.reply({ content: 'That LFG button is invalid.', ephemeral: true });
  }
  const post = getLfgPost(interaction.guildId, rawId);
  if (!post || post.messageId !== interaction.message.id) {
    return interaction.reply({ content: 'This LFG post is no longer available.', ephemeral: true });
  }

  if (action === 'join') {
    await interaction.deferReply({ ephemeral: true });
    const result = await joinLfgPost(interaction.guildId, rawId, interaction.user.id);
    if (result.error) {
      if (result.post) await syncLfgMessage(interaction.guild, result.post);
      return interaction.editReply({ content: lfgError(result.error) });
    }
    await syncLfgMessage(interaction.guild, result.post);
    const notified = await notifyHost(client, result.post, interaction.user);
    return interaction.editReply({ content: '✅ You joined **' + rawId + '** (' + result.post.players.length + '/' + result.post.slots + ' players).' + (notified ? ' The host has been notified by DM.' : ' I could not DM the host; they may have DMs disabled.') });
  }

  if (action === 'leave') {
    await interaction.deferReply({ ephemeral: true });
    const result = await leaveLfgPost(interaction.guildId, rawId, interaction.user.id);
    if (result.error) return interaction.editReply({ content: lfgError(result.error) });
    await syncLfgMessage(interaction.guild, result.post);
    return interaction.editReply({ content: result.post.status === 'closed' ? 'The host left, so this group has been closed.' : 'You left **' + rawId + '**.' });
  }

  await interaction.deferReply({ ephemeral: true });
  const result = await closeLfgPost(interaction.guildId, rawId, interaction.user.id);
  if (result.error) return interaction.editReply({ content: lfgError(result.error) });
  await syncLfgMessage(interaction.guild, result.post);
  return interaction.editReply({ content: '🔒 You closed **' + rawId + '**.' });
}
