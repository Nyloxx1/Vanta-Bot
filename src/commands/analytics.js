import { EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { auditGuild } from '../lib/server-config.js';
import {
  getGuildActivitySummary,
  getGuildAnalyticsRetention,
  setGuildAnalyticsRetention,
  purgeGuildAnalytics,
} from '../lib/store.js';
import { calculateServerHealthScore, validateAnalyticsRetention } from '../lib/analytics-system.js';

export const data = new SlashCommandBuilder()
  .setName('analytics')
  .setDescription('Privacy-aware server activity and operational analytics.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName('overview').setDescription('View aggregate server activity.')
    .addIntegerOption(o => o.setName('days').setDescription('Reporting window').addChoices({ name: '7 days', value: 7 }, { name: '30 days', value: 30 })))
  .addSubcommand(s => s.setName('retention').setDescription('View or change analytics data retention.')
    .addIntegerOption(o => o.setName('days').setDescription('Retention period (7–90 days)')))
  .addSubcommand(s => s.setName('purge').setDescription('Delete activity records older than the configured retention period.')
    .addBooleanOption(o => o.setName('confirm').setDescription('Confirm permanent deletion of expired aggregate records').setRequired(true)))
  .addSubcommand(s => s.setName('health').setDescription('Calculate a server configuration health score.'));

function canManage(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
    || interaction.guild?.ownerId === interaction.user.id;
}

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Use analytics inside a server.', ephemeral: true });
  if (!canManage(interaction)) return interaction.reply({ content: 'You need Manage Server to view or configure server analytics.', ephemeral: true });

  const sub = interaction.options.getSubcommand();
  if (sub === 'overview') {
    const days = interaction.options.getInteger('days') || 7;
    const summary = getGuildActivitySummary(interaction.guildId, days);
    const messages = summary.reduce((total, day) => total + day.messages, 0);
    const joins = summary.reduce((total, day) => total + day.joins, 0);
    const activeDays = summary.filter(day => day.messages > 0).length;
    const retention = getGuildAnalyticsRetention(interaction.guildId);
    const lines = summary.slice(-7).reverse().map(day => '`' + day.dayUtc + '` · ' + day.messages.toLocaleString() + ' messages · ' + day.joins + ' joins');
    const embed = new EmbedBuilder().setColor(0x9b6dff).setTitle('VANTA • Activity overview')
      .setDescription('Aggregate activity only. VANTA does not store message contents or member-level activity identities for this report.')
      .addFields(
        { name: 'Messages', value: messages.toLocaleString(), inline: true },
        { name: 'Member joins', value: joins.toLocaleString(), inline: true },
        { name: 'Active days', value: activeDays + ' / ' + days, inline: true },
        { name: 'Retention', value: retention + ' days', inline: true },
        { name: 'Daily activity', value: lines.join('\n') || 'No activity recorded yet.' },
      ).setFooter({ text: 'Reporting window: last ' + days + ' days · UTC' });
    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  if (sub === 'retention') {
    const requested = interaction.options.getInteger('days');
    if (requested === null) return interaction.reply({ content: 'Current analytics retention: **' + getGuildAnalyticsRetention(interaction.guildId) + ' days**. Set a value from 7 to 90 with /analytics retention days.', ephemeral: true });
    if (!validateAnalyticsRetention(requested)) return interaction.reply({ content: 'Choose a retention period between 7 and 90 whole days.', ephemeral: true });
    await setGuildAnalyticsRetention(interaction.guildId, requested);
    return interaction.reply({ content: '✅ Analytics retention set to **' + requested + ' days**. Expired daily aggregates will be deleted automatically.', ephemeral: true });
  }

  if (sub === 'purge') {
    if (!interaction.options.getBoolean('confirm')) return interaction.reply({ content: 'No data was deleted. Run /analytics purge again with confirm set to true to permanently delete expired records.', ephemeral: true });
    const deleted = await purgeGuildAnalytics(interaction.guildId);
    return interaction.reply({ content: '🧹 Deleted **' + deleted + '** expired daily activity records. Records inside the retention window were kept.', ephemeral: true });
  }

  await interaction.deferReply({ ephemeral: true });
  const guild = interaction.guild;
  const settings = (await import('../lib/store.js')).getGuildSettings(guild.id);
  const audit = auditGuild(guild, settings);
  const bot = guild.members.me || await guild.members.fetchMe().catch(() => null);
  const required = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageRoles,
  ];
  const missing = required.filter(permission => !bot?.permissions.has(permission)).length;
  const score = calculateServerHealthScore({ warnings: audit.warnings.length, missingPermissions: missing });
  const colour = score >= 85 ? 0x35b86b : score >= 60 ? 0xe0a030 : 0xd94b4b;
  const embed = new EmbedBuilder().setColor(colour).setTitle('VANTA • Server health score')
    .setDescription('**' + score + ' / 100**\n\nThis score reflects VANTA configuration warnings and key bot permissions. It is a diagnostic indicator, not a security guarantee.')
    .addFields(
      { name: 'Configuration warnings', value: String(audit.warnings.length), inline: true },
      { name: 'Missing key permissions', value: String(missing), inline: true },
      { name: 'Guild size', value: guild.memberCount.toLocaleString() + ' members', inline: true },
      { name: 'Details', value: audit.warnings.slice(0, 6).map(w => '⚠️ ' + w).join('\n') || 'No configuration warnings found.' },
    ).setTimestamp();
  return interaction.editReply({ embeds: [embed] });
}
