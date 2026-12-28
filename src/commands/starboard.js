import { SlashCommandBuilder, ChannelType, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings, getStarboardEntriesForChannel, removeStarboardEntry } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('starboard')
  .setDescription('Configure the server starboard.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(sub => sub
    .setName('setup')
    .setDescription('Choose where popular messages are highlighted.')
    .addChannelOption(option => option.setName('channel').setDescription('Starboard text channel').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addIntegerOption(option => option.setName('threshold').setDescription('Required star reactions (2–50)').setMinValue(2).setMaxValue(50).setRequired(true))
    .addStringOption(option => option.setName('emoji').setDescription('Reaction emoji to track (default ⭐)').setMaxLength(16)))
  .addSubcommand(sub => sub.setName('exclude').setDescription('Exclude a channel from the starboard.')
    .addChannelOption(option => option.setName('channel').setDescription('Channel to exclude').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(sub => sub.setName('include').setDescription('Allow a channel to appear on the starboard again.')
    .addChannelOption(option => option.setName('channel').setDescription('Channel to include').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(sub => sub.setName('status').setDescription('View starboard settings.'))
  .addSubcommand(sub => sub.setName('disable').setDescription('Stop tracking new starboard reactions.'));

export async function execute(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return interaction.reply({ content: 'You need Manage Server to configure the starboard.', ephemeral: true });
  }
  const action = interaction.options.getSubcommand();
  const settings = getGuildSettings(interaction.guildId);
  if (action === 'status') {
    const excluded = settings.starboardExcludedChannelIds || [];
    return interaction.reply({ content: '⭐ **Starboard settings**\nChannel: ' + (settings.starboardChannelId ? '<#' + settings.starboardChannelId + '>' : 'Not configured') + '\nThreshold: **' + (settings.starboardThreshold || 3) + '**\nEmoji: ' + (settings.starboardEmoji || '⭐') + '\nExcluded channels: ' + (excluded.length ? excluded.map(id => '<#' + id + '>').join(', ') : 'None'), ephemeral: true });
  }
  if (action === 'exclude' || action === 'include') {
    const channel = interaction.options.getChannel('channel', true);
    if (!channel?.isTextBased() || channel.guildId !== interaction.guildId) return interaction.reply({ content: 'Choose a text channel in this server.', ephemeral: true });
    const excluded = new Set(settings.starboardExcludedChannelIds || []);
    if (action === 'exclude') excluded.add(channel.id); else excluded.delete(channel.id);
    await updateGuildSettings(interaction.guildId, { starboardExcludedChannelIds: [...excluded] });
    if (action === 'exclude') {
      const entries = getStarboardEntriesForChannel(interaction.guildId, channel.id);
      for (const entry of entries) {
        const destination = await interaction.guild.channels.fetch(entry.starboardChannelId).catch(() => null);
        const posted = destination?.isTextBased() ? await destination.messages.fetch(entry.starboardMessageId).catch(() => null) : null;
        if (posted) await posted.delete().catch(() => null);
        await removeStarboardEntry(interaction.guildId, entry.sourceMessageId);
      }
    }
    return interaction.reply({ content: action === 'exclude' ? channel + ' is excluded. Existing starboard entries from that channel have been removed.' : channel + ' can appear on the starboard again.', ephemeral: true });
  }
  if (action === 'disable') {
    await updateGuildSettings(interaction.guildId, { starboardChannelId: null });
    return interaction.reply({ content: 'Starboard disabled. Existing highlighted posts have been left in place.', ephemeral: true });
  }

  const channel = interaction.options.getChannel('channel');
  const threshold = interaction.options.getInteger('threshold');
  const emoji = (interaction.options.getString('emoji') || '⭐').trim();
  if (!channel?.isTextBased() || channel.guildId !== interaction.guildId) {
    return interaction.reply({ content: 'Choose a text channel in this server.', ephemeral: true });
  }
  if (!emoji || emoji.length > 16 || /<a?:\w+:\d+>/.test(emoji)) {
    return interaction.reply({ content: 'Use one standard Unicode emoji, such as ⭐ or 🌟.', ephemeral: true });
  }

  const bot = await interaction.guild.members.fetchMe();
  const permissions = channel.permissionsFor(bot);
  if (!permissions?.has([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.ReadMessageHistory,
  ])) {
    return interaction.reply({ content: 'VANTA needs View Channel, Send Messages, Embed Links and Read Message History in the selected channel.', ephemeral: true });
  }

  await updateGuildSettings(interaction.guildId, {
    starboardChannelId: channel.id,
    starboardThreshold: threshold,
    starboardEmoji: emoji,
  });
  return interaction.reply({
    content: '⭐ Starboard configured. Channel: ' + channel + ' • Threshold: **' + threshold + '** reactions • Emoji: ' + emoji + '.\nNew matching reactions will be tracked automatically.',
    ephemeral: true,
  });
}
