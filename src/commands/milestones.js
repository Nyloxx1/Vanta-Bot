import { SlashCommandBuilder, ChannelType, PermissionFlagsBits } from 'discord.js';
import { getGuildSettings, updateGuildSettings } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('milestones')
  .setDescription('Configure server membership anniversary celebrations.')
  .addSubcommand(sub => sub.setName('setup').setDescription('Choose the channel for member anniversaries.')
    .addChannelOption(option => option.setName('channel').setDescription('Announcement channel').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(sub => sub.setName('disable').setDescription('Disable member anniversary announcements.'))
  .addSubcommand(sub => sub.setName('status').setDescription('View member anniversary settings.'));

export async function execute(interaction) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'Member milestones are only available inside a server.', ephemeral: true });
  const action = interaction.options.getSubcommand();
  const settings = getGuildSettings(interaction.guildId);
  if (action === 'status') {
    const channel = settings.memberMilestonesChannelId ? '<#' + settings.memberMilestonesChannelId + '>' : 'Not configured';
    return interaction.reply({ content: '🎉 **Member milestones**\nAnnouncement channel: ' + channel + '\nVANTA records join dates from the time this feature is enabled; older members are not backfilled automatically.', ephemeral: true });
  }
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return interaction.reply({ content: 'You need Manage Server to configure member milestones.', ephemeral: true });
  }
  if (action === 'disable') {
    await updateGuildSettings(interaction.guildId, { memberMilestonesChannelId: null });
    return interaction.reply({ content: 'Member anniversary announcements have been disabled. Existing records are retained until members leave.', ephemeral: true });
  }
  const channel = interaction.options.getChannel('channel', true);
  const bot = interaction.guild.members.me ?? await interaction.guild.members.fetchMe().catch(() => null);
  if (!channel?.isTextBased() || channel.guildId !== interaction.guildId) {
    return interaction.reply({ content: 'Choose a text channel in this server.', ephemeral: true });
  }
  if (!channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) {
    return interaction.reply({ content: 'VANTA needs View Channel and Send Messages in the selected channel.', ephemeral: true });
  }
  await updateGuildSettings(interaction.guildId, { memberMilestonesChannelId: channel.id });
  return interaction.reply({ content: '✅ Member anniversaries will be announced in ' + channel + '. Join dates are tracked from now on; existing members will be recorded as they rejoin.', ephemeral: true });
}
