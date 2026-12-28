import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { getSeason, configureSeason, getSeasonXp, getSeasonLeaderboard, claimSeasonRewards } from '../lib/store.js';
import { SEASON_REWARD_TIERS, isSeasonActive } from '../lib/season-system.js';
import { durationToMs, DURATION_UNIT_CHOICES } from '../lib/time-input.js';
export const data = new SlashCommandBuilder().setName('season').setDescription('View and manage seasonal progression.')
  .addSubcommand(s => s.setName('view').setDescription('View the current season and your progress.'))
  .addSubcommand(s => s.setName('leaderboard').setDescription('View the seasonal XP leaderboard.'))
  .addSubcommand(s => s.setName('rewards').setDescription('Claim seasonal milestone rewards.'))
  .addSubcommand(s => s.setName('setup').setDescription('Configure a season (Manage Server).')
    .addStringOption(o => o.setName('name').setDescription('Season name').setRequired(true).setMaxLength(40))
    .addIntegerOption(o => o.setName('starts_in').setDescription('How long from now the season begins').setRequired(true).setMinValue(1).setMaxValue(525600))
    .addStringOption(o => o.setName('starts_unit').setDescription('Time unit until the season begins').setRequired(true).addChoices(...DURATION_UNIT_CHOICES))
    .addIntegerOption(o => o.setName('duration').setDescription('How long the season lasts').setRequired(true).setMinValue(1).setMaxValue(525600))
    .addStringOption(o => o.setName('duration_unit').setDescription('Time unit for the season duration').setRequired(true).addChoices(...DURATION_UNIT_CHOICES)));
export async function execute(i) {
  const action = i.options.getSubcommand();
  const season = getSeason(i.guildId);
  if (action === 'setup') {
    if (!i.memberPermissions?.has('ManageGuild')) return i.reply({ content: 'You need Manage Server to configure seasons.', ephemeral: true });
    const startsInMs = durationToMs(i.options.getInteger('starts_in', true), i.options.getString('starts_unit', true), 365);
    const durationMs = durationToMs(i.options.getInteger('duration', true), i.options.getString('duration_unit', true), 365);
    if (!startsInMs || !durationMs) return i.reply({ content: 'Choose valid start and duration values, each up to 365 days.', ephemeral: true });
    const startsAt = Date.now() + startsInMs;
    const endsAt = startsAt + durationMs;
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
