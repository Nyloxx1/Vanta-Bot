import { SlashCommandBuilder, PermissionFlagsBits, ChannelType, EmbedBuilder } from 'discord.js';
import { getInviteTrackingSettings, updateInviteTrackingSettings, getInviteLeaderboard, getInviteUserStats } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('invites')
  .setDescription('Track invite attribution and member referrals.')
  .addSubcommand(s => s.setName('setup').setDescription('Enable invite tracking and choose an attribution log channel.')
    .addChannelOption(o => o.setName('channel').setDescription('Channel for invite join attribution').addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(s => s.setName('disable').setDescription('Stop recording new invite attributions.'))
  .addSubcommand(s => s.setName('sync').setDescription('Refresh the invite baseline without changing existing counts.'))
  .addSubcommand(s => s.setName('leaderboard').setDescription('Show the members who invited the most people.'))
  .addSubcommand(s => s.setName('user').setDescription('Show invite joins attributed to a member.')
    .addUserOption(o => o.setName('member').setDescription('Member to inspect; defaults to you.')));

async function fetchInviteBaseline(guild, client) {
  const bot = guild.members.me ?? await guild.members.fetchMe().catch(() => null);
  if (!bot?.permissions.has(PermissionFlagsBits.ManageGuild)) {
    throw new Error('VANTA needs the Manage Server permission to read invite usage.');
  }
  const invites = await guild.invites.fetch();
  client.inviteCache ??= new Map();
  client.inviteCache.set(guild.id, new Map(invites.map(invite => [invite.code, {
    code: invite.code, uses: Number(invite.uses) || 0, inviterId: invite.inviter?.id ?? null,
  }])));
  return invites.size;
}

export async function execute(interaction, client) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'Invite tracking is only available inside a server.', ephemeral: true });
  const sub = interaction.options.getSubcommand();
  const settings = getInviteTrackingSettings(interaction.guildId);
  if (sub === 'setup') {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ content: 'You need Manage Server to configure invite tracking.', ephemeral: true });
    }
    const channel = interaction.options.getChannel('channel', true);
    const bot = interaction.guild.members.me ?? await interaction.guild.members.fetchMe().catch(() => null);
    if (!channel?.isTextBased() || channel.guildId !== interaction.guildId) {
      return interaction.reply({ content: 'Choose a text channel in this server.', ephemeral: true });
    }
    if (!channel.permissionsFor(bot)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
      return interaction.reply({ content: 'VANTA needs View Channel, Send Messages and Embed Links in the selected channel.', ephemeral: true });
    }
    try { await fetchInviteBaseline(interaction.guild, client); }
    catch (error) { return interaction.reply({ content: 'Invite tracking could not be enabled: ' + error.message, ephemeral: true }); }
    await updateInviteTrackingSettings(interaction.guildId, { enabled: true, logChannelId: channel.id });
    return interaction.reply({ content: 'Invite tracking enabled. New joins are attributed only when Discord exposes one unambiguous invite-use increase. Existing invite counts are used as the baseline.', ephemeral: true });
  }
  if (sub === 'disable') {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: 'You need Manage Server to change invite tracking.', ephemeral: true });
    await updateInviteTrackingSettings(interaction.guildId, { enabled: false });
    return interaction.reply({ content: 'Invite tracking disabled. Previously recorded counts have been preserved.', ephemeral: true });
  }
  if (sub === 'sync') {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) return interaction.reply({ content: 'You need Manage Server to refresh invite tracking.', ephemeral: true });
    try {
      const count = await fetchInviteBaseline(interaction.guild, client);
      return interaction.reply({ content: 'Invite baseline refreshed from ' + count + ' active invite(s). Existing attribution totals were not changed.', ephemeral: true });
    } catch (error) {
      return interaction.reply({ content: 'Could not refresh invites: ' + error.message, ephemeral: true });
    }
  }
  if (!settings.enabled) return interaction.reply({ content: 'Invite tracking is not enabled. Ask an administrator to run /invites setup.', ephemeral: true });
  if (sub === 'user') {
    const target = interaction.options.getUser('member') ?? interaction.user;
    const stats = getInviteUserStats(interaction.guildId, target.id);
    const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('Invite stats • ' + target.tag)
      .setThumbnail(target.displayAvatarURL())
      .setDescription('**' + stats.joins + '** join(s) attributed to this member.\n\nCounts represent joins VANTA could confidently attribute; they are not a count of currently retained members.');
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
  const rows = getInviteLeaderboard(interaction.guildId, 10);
  const description = rows.map((entry, index) => '**' + (index + 1) + '.** <@' + entry.inviterId + '> — **' + entry.joins + '** join(s)').join('\n');
  const total = rows.reduce((sum, entry) => sum + entry.joins, 0);
  return interaction.reply({
    embeds: [new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Invite leaderboard')
      .setDescription(description || 'No confidently attributed joins have been recorded yet.')
      .setFooter({ text: total + ' attributed join(s) across the top ' + rows.length + ' inviter(s)' })],
    ephemeral: true,
  });
}
