import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getCases } from '../lib/store.js';
import { buildModeratorStats } from '../lib/moderation-insights.js';

export const data = new SlashCommandBuilder()
  .setName('modstats')
  .setDescription('View aggregate moderation activity for this server.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .addIntegerOption(o => o.setName('days').setDescription('Reporting window (7, 30 or 90 days)').addChoices(
    { name: 'Last 7 days', value: 7 },
    { name: 'Last 30 days', value: 30 },
    { name: 'Last 90 days', value: 90 },
  ));

export async function execute(interaction) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'Moderation statistics are only available inside a server.', ephemeral: true });
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers)) {
    return interaction.reply({ content: 'You need Moderate Members to view staff moderation statistics.', ephemeral: true });
  }
  const days = interaction.options.getInteger('days') ?? 30;
  const stats = buildModeratorStats(getCases(interaction.guildId), Date.now(), days);
  const moderatorLines = stats.moderators.slice(0, 10).map((row, index) => '**' + (index + 1) + '.** <@' + row.moderatorId + '> — ' + row.count).join('\n');
  const typeLines = stats.types.map(row => '**' + row.type + '** — ' + row.count).join('\n');
  const embed = new EmbedBuilder().setColor(0x9B6DFF).setTitle('VANTA • Moderation activity')
    .setDescription('Aggregate moderation cases recorded in the last **' + days + ' days**. This is an activity summary, not a staff performance ranking.')
    .addFields(
      { name: 'Total cases', value: String(stats.total), inline: true },
      { name: 'Active moderators', value: String(stats.moderators.length), inline: true },
      { name: 'Action breakdown', value: typeLines || 'No cases recorded.' },
      { name: 'Moderator activity', value: moderatorLines || 'No moderator activity recorded.' },
    )
    .setFooter({ text: 'Guild-scoped case data • Use /modlogs for individual case details' });
  return interaction.reply({ embeds: [embed], ephemeral: true });
}
