import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getSeason, configureSeason, getSeasonXp, getSeasonLeaderboard, claimSeasonRewards } from '../lib/store.js';
import { SEASON_REWARD_TIERS, isSeasonActive } from '../lib/season-system.js';
export const data = new SlashCommandBuilder().setName('season').setDescription('View and manage seasonal progression.')
  .addSubcommand(s => s.setName('view').setDescription('View the current season and your progress.'))
  .addSubcommand(s => s.setName('leaderboard').setDescription('View the seasonal XP leaderboard.'))
  .addSubcommand(s => s.setName('rewards').setDescription('Claim seasonal milestone rewards.'))
  .addSubcommand(s => s.setName('setup').setDescription('Configure a season (Manage Server).')
    .addStringOption(o => o.setName('name').setDescription('Season name').setRequired(true).setMaxLength(40))
    .addStringOption(o => o.setName('starts').setDescription('Start date and time in ISO format').setRequired(true))
    .addStringOption(o => o.setName('ends').setDescription('End date and time in ISO format').setRequired(true)));
export async function execute(i) {
  const action = i.options.getSubcommand();
  const season = getSeason(i.guildId);
  if (action === 'setup') {
    if (!i.memberPermissions?.has('ManageGuild')) return i.reply({ content: 'You need Manage Server to configure seasons.', ephemeral: true });
    const startsAt = Date.parse(i.options.getString('starts')), endsAt = Date.parse(i.options.getString('ends'));
    if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || startsAt >= endsAt) return i.reply({ content: 'Enter valid ISO dates. The end date must be after the start date.', ephemeral: true });
    const saved = await configureSeason(i.guildId, { name: i.options.getString('name'), startsAt, endsAt });
    return i.reply({ content: '✅ Season **' + saved.name + '** saved. Seasonal XP will be tracked during its dates.', ephemeral: true });
  }
  if (!season) return i.reply({ content: 'No season is configured yet. A server administrator can use /season setup.', ephemeral: true });
  if (action === 'leaderboard') {
    const rows = getSeasonLeaderboard(i.guildId);
    const lines = await Promise.all(rows.map(async (entry, index) => {
      const member = await i.guild.members.fetch(entry.userId).catch(() => null);
      return (index + 1) + '. **' + (member?.displayName ?? 'Former member') + '** — ' + entry.xp.toLocaleString() + ' seasonal XP';
    }));
    return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('🏆 ' + season.name + ' leaderboard').setDescription(lines.join('\n') || 'No seasonal XP earned yet.')] });
  }
  if (action === 'rewards') {
    const result = await claimSeasonRewards(i.guildId, i.user.id);
    return i.reply({ content: result.claimed.length ? '🎁 Claimed ' + result.claimed.map(t => '**' + t.title + '**').join(', ') + ' for **' + result.coins + ' V-Coins**.' : 'No new seasonal milestone rewards are ready to claim.', ephemeral: true });
  }
  const xp = getSeasonXp(i.guildId, i.user.id), active = isSeasonActive(season), next = SEASON_REWARD_TIERS.find(tier => xp < tier.xp);
  const tierLines = SEASON_REWARD_TIERS.map(tier => (xp >= tier.xp ? '✅ ' : '▫️ ') + '**' + tier.title + '** — ' + tier.xp.toLocaleString() + ' XP · ' + tier.coins + ' V-Coins');
  return i.reply({ embeds: [new EmbedBuilder().setColor(0x8b5cf6).setTitle('◈ ' + season.name).setDescription('Status: **' + (active ? 'Active' : Date.now() < season.startsAt ? 'Upcoming' : 'Ended') + '**\nYour seasonal XP: **' + xp.toLocaleString() + '**' + (next ? '\nNext milestone: **' + next.title + '** at ' + next.xp.toLocaleString() + ' XP' : '\n🏆 All seasonal XP milestones reached!') + '\n\n**Milestone rewards**\n' + tierLines.join('\n')).setFooter({ text: 'Seasonal XP is separate from lifetime XP.' })] });
}
