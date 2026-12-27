import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getCases } from '../lib/store.js';

export const data = new SlashCommandBuilder()
  .setName('modlogs')
  .setDescription('Search the server moderation case timeline.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .addUserOption(o => o.setName('user').setDescription('Filter by member'))
  .addStringOption(o => o.setName('case_id').setDescription('Find an exact case reference').setMaxLength(13))
  .addStringOption(o => o.setName('type').setDescription('Filter by action type').addChoices(
    { name: 'Warning', value: 'WARN' }, { name: 'Ban', value: 'BAN' }, { name: 'Kick', value: 'KICK' },
    { name: 'Timeout', value: 'TIMEOUT' }, { name: 'Untimeout', value: 'UNTIMEOUT' }, { name: 'Automod', value: 'AUTOMOD' }, { name: 'Mass mention', value: 'MASS_MENTION' }, { name: 'Purge', value: 'PURGE' }
  ))
  .addIntegerOption(o => o.setName('limit').setDescription('Number of results (1–15)').setMinValue(1).setMaxValue(15));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Moderation cases are only available inside a server.', ephemeral: true });
  const user = interaction.options.getUser('user');
  const caseId = interaction.options.getString('case_id')?.trim().toUpperCase();
  const type = interaction.options.getString('type');
  const limit = interaction.options.getInteger('limit') ?? 10;
  let rows = getCases(interaction.guildId, user?.id);
  if (caseId) rows = rows.filter(entry => entry.caseId?.toUpperCase() === caseId);
  if (type) rows = rows.filter(entry => entry.type === type);
  rows = rows.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  if (caseId && !rows.length) return interaction.reply({ content: 'No case with reference **' + caseId + '** was found in this server.', ephemeral: true });
  const description = rows.map(entry => {
    const id = entry.caseId ? '**' + entry.caseId + '** • ' : '';
    const reason = (entry.reason || 'No reason provided').replace(/\s+/g, ' ').slice(0, 180);
    return id + '**' + entry.type + '** • <@' + entry.userId + '>\n' + reason + '\nModerator: <@' + entry.moderatorId + '> • <t:' + Math.floor(new Date(entry.createdAt).getTime() / 1000) + ':R>';
  }).join('\n\n');
  const filters = [user ? 'Member: ' + user.tag : null, type ? 'Type: ' + type : null, caseId ? 'Case: ' + caseId : null].filter(Boolean);
  const embed = new EmbedBuilder().setColor(0x9B6DFF)
    .setTitle('Moderation case timeline')
    .setDescription(description || 'No moderation cases match those filters.')
    .setFooter({ text: (filters.length ? filters.join(' • ') + ' • ' : '') + 'Showing up to ' + limit + ' newest cases' });
  return interaction.reply({ embeds: [embed], ephemeral: true });
}
