import { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { getCases } from '../lib/store.js';
import { filterModerationCases } from '../lib/moderation-records.js';

export const data = new SlashCommandBuilder()
  .setName('modlogs')
  .setDescription('Search the server moderation case timeline.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
  .addUserOption(o => o.setName('user').setDescription('Filter by member'))
  .addStringOption(o => o.setName('case_id').setDescription('Find an exact case reference').setMaxLength(13))
  .addUserOption(o => o.setName('moderator').setDescription('Filter by staff member who performed the action'))
  .addStringOption(o => o.setName('search').setDescription('Search within recorded reasons').setMaxLength(100))
  .addStringOption(o => o.setName('type').setDescription('Filter by action type').addChoices(
    { name: 'Warning', value: 'WARN' }, { name: 'Ban', value: 'BAN' }, { name: 'Kick', value: 'KICK' },
    { name: 'Timeout', value: 'TIMEOUT' }, { name: 'Untimeout', value: 'UNTIMEOUT' }, { name: 'Automod', value: 'AUTOMOD' }, { name: 'Mass mention', value: 'MASS_MENTION' }, { name: 'Purge', value: 'PURGE' }
  ))
  .addIntegerOption(o => o.setName('limit').setDescription('Results per page (1–15)').setMinValue(1).setMaxValue(15))
  .addIntegerOption(o => o.setName('page').setDescription('Page number (1–50)').setMinValue(1).setMaxValue(50));

export async function execute(interaction) {
  if (!interaction.guild) return interaction.reply({ content: 'Moderation cases are only available inside a server.', ephemeral: true });
  const user = interaction.options.getUser('user');
  const moderator = interaction.options.getUser('moderator');
  const caseId = interaction.options.getString('case_id')?.trim().toUpperCase();
  const type = interaction.options.getString('type');
  const search = interaction.options.getString('search')?.trim() ?? '';
  const limit = interaction.options.getInteger('limit') ?? 10;
  const page = interaction.options.getInteger('page') ?? 1;
  const filtered = filterModerationCases(getCases(interaction.guildId), {
    userId: user?.id,
    moderatorId: moderator?.id,
    caseId,
    type,
    search,
  });
  const total = filtered.length;
  const rows = filtered.slice((page - 1) * limit, page * limit);
  if (caseId && !total) return interaction.reply({ content: 'No case with reference **' + caseId + '** was found in this server.', ephemeral: true });
  if (page > 1 && !rows.length) return interaction.reply({ content: 'There are only ' + Math.max(1, Math.ceil(total / limit)) + ' page(s) for those filters.', ephemeral: true });
  const description = rows.map(entry => {
    const id = entry.caseId ? '**' + entry.caseId + '** • ' : '';
    const reason = (entry.reason || 'No reason provided').replace(/\s+/g, ' ').slice(0, 180);
    return id + '**' + entry.type + '** • <@' + entry.userId + '>\n' + reason + '\nModerator: <@' + entry.moderatorId + '> • <t:' + Math.floor(new Date(entry.createdAt).getTime() / 1000) + ':R>';
  }).join('\n\n');
  const filters = [user ? 'Member: ' + user.tag : null, moderator ? 'Moderator: ' + moderator.tag : null, type ? 'Type: ' + type : null, caseId ? 'Case: ' + caseId : null, search ? 'Reason contains: ' + search : null].filter(Boolean);
  const embed = new EmbedBuilder().setColor(0x9B6DFF)
    .setTitle('Moderation case timeline')
    .setDescription(description || 'No moderation cases match those filters.')
    .setFooter({ text: (filters.length ? filters.join(' • ') + ' • ' : '') + 'Page ' + page + ' • ' + total + ' matching case(s) • ' + limit + ' per page' });
  return interaction.reply({ embeds: [embed], ephemeral: true });
}
