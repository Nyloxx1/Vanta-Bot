import { SlashCommandBuilder, ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { getGuildSettings, updateGuildSettings, createSocialPost, setSocialPostMessage, reportSocialPost, removeSocialPost } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('social')
  .setDescription('Share and moderate community posts.')
  .addSubcommand(s => s.setName('setup').setDescription('Configure the community social-feed channel.')
    .addChannelOption(o => o.setName('channel').setDescription('Social-feed channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(s => s.setName('disable').setDescription('Disable new social-feed posts.'))
  .addSubcommand(s => s.setName('post').setDescription('Publish a post to the community feed.')
    .addStringOption(o => o.setName('content').setDescription('Your post (1–1500 characters)').setMinLength(1).setMaxLength(1500).setRequired(true)))
  .addSubcommand(s => s.setName('remove').setDescription('Remove a reported or inappropriate social post (staff).')
    .addStringOption(o => o.setName('post_id').setDescription('Social post reference').setRequired(true).setMaxLength(20)));

export async function execute(i) {
  if (!i.inGuild()) return i.reply({ content: 'The social feed is only available inside a server.', ephemeral: true });
  const action = i.options.getSubcommand();
  const settings = getGuildSettings(i.guildId);
  if (action === 'setup') {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return i.reply({ content: 'You need Manage Server to configure the social feed.', ephemeral: true });
    const channel = i.options.getChannel('channel', true);
    const bot = i.guild.members.me ?? await i.guild.members.fetchMe().catch(() => null);
    if (!channel?.isTextBased() || channel.guildId !== i.guildId) return i.reply({ content: 'Choose a text channel in this server.', ephemeral: true });
    if (!channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return i.reply({ content: 'VANTA needs View Channel, Send Messages and Embed Links in the selected channel.', ephemeral: true });
    await updateGuildSettings(i.guildId, { socialChannelId: channel.id });
    return i.reply({ content: '✅ Social feed configured in ' + channel + '.', ephemeral: true });
  }
  if (action === 'disable') {
    if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return i.reply({ content: 'You need Manage Server to disable the social feed.', ephemeral: true });
    await updateGuildSettings(i.guildId, { socialChannelId: null });
    return i.reply({ content: 'The social feed is disabled. Existing posts remain visible until moderated.', ephemeral: true });
  }
  if (action === 'post') {
    if (!settings.socialChannelId) return i.reply({ content: 'The social feed is not configured. Ask an administrator to run /social setup.', ephemeral: true });
    const channel = await i.guild.channels.fetch(settings.socialChannelId).catch(() => null);
    if (!channel?.isTextBased()) return i.reply({ content: 'The configured social-feed channel is unavailable. Ask an administrator to configure it again.', ephemeral: true });
    const content = i.options.getString('content', true).trim();
    const post = await createSocialPost({ guildId: i.guildId, userId: i.user.id, channelId: channel.id, content });
    const embed = new EmbedBuilder().setColor(0x8B5CF6).setAuthor({ name: i.member?.displayName || i.user.username, iconURL: i.user.displayAvatarURL() }).setDescription(content).setFooter({ text: 'VANTA Social • ' + post.id }).setTimestamp();
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('vanta:social:report:' + post.id).setLabel('Report post').setStyle(ButtonStyle.Secondary));
    const sent = await channel.send({ embeds: [embed], components: [row], allowedMentions: { parse: [] } }).catch(() => null);
    if (!sent) {
      await removeSocialPost(i.guildId, post.id, i.client.user.id);
      return i.reply({ content: 'VANTA could not publish to the configured channel. Check its permissions.', ephemeral: true });
    }
    await setSocialPostMessage(i.guildId, post.id, sent.id);
    return i.reply({ content: '✅ Your post was published in ' + channel + '.', ephemeral: true });
  }
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageMessages) && !i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return i.reply({ content: 'You need Manage Messages or Manage Server to remove social posts.', ephemeral: true });
  }
  const postId = i.options.getString('post_id', true);
  const result = await removeSocialPost(i.guildId, postId, i.user.id);
  if (result.error) return i.reply({ content: 'That post was not found or has already been removed.', ephemeral: true });
  const channel = await i.guild.channels.fetch(result.post.channelId).catch(() => null);
  const message = channel?.isTextBased() && result.post.messageId ? await channel.messages.fetch(result.post.messageId).catch(() => null) : null;
  if (message) await message.delete().catch(() => null);
  return i.reply({ content: 'The social post was removed. Its moderation record has been retained.', ephemeral: true });
}

export async function handleComponent(i) {
  const [, command, action, postId] = i.customId.split(':');
  if (command !== 'social' || action !== 'report' || !i.inGuild()) return;
  const result = await reportSocialPost(i.guildId, postId, i.user.id);
  if (result.error === 'self-report') return i.reply({ content: 'You cannot report your own post.', ephemeral: true });
  if (result.error === 'duplicate') return i.reply({ content: 'You have already reported this post.', ephemeral: true });
  if (result.error) return i.reply({ content: 'This post is no longer available for reporting.', ephemeral: true });
  if (result.reports === 1) {
    const settings = getGuildSettings(i.guildId);
    const log = settings.logChannelId ? await i.guild.channels.fetch(settings.logChannelId).catch(() => null) : null;
    if (log?.isTextBased()) await log.send({ content: '🚩 **Social post reported**\nPost: **' + result.post.id + '**\nAuthor: <@' + result.post.userId + '>\nReporter: <@' + i.user.id + '>\nUse `/social remove post_id:' + result.post.id + '` to review and remove it if necessary.', allowedMentions: { parse: [] } }).catch(() => null);
  }
  return i.reply({ content: 'Thanks. Your report has been sent to the server staff.', ephemeral: true });
}
