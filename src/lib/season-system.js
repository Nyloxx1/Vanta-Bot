export const SEASON_REWARD_TIERS = [
  { id: 'bronze', xp: 500, coins: 100, title: 'Bronze contender' },
  { id: 'silver', xp: 1500, coins: 250, title: 'Silver contender' },
  { id: 'gold', xp: 3000, coins: 500, title: 'Gold contender' },
];
export function validateSeason({ name, startsAt, endsAt }) {
  if (typeof name !== 'string' || name.trim().length < 3 || name.trim().length > 40) throw new Error('Season name must be 3–40 characters.');
  if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || startsAt >= endsAt) throw new Error('Season dates are invalid. The end must be after the start.');
  return { name: name.trim(), startsAt, endsAt };
}
export function isSeasonActive(season, now = Date.now()) {
  return Boolean(season && Number.isSafeInteger(season.startsAt) && Number.isSafeInteger(season.endsAt) && now >= season.startsAt && now < season.endsAt);
}
export function getSeasonTier(xp) {
  return [...SEASON_REWARD_TIERS].reverse().find(tier => xp >= tier.xp) ?? null;
}
export function buildSeasonLeaderboard(entries, guildId, seasonId, limit = 10) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) throw new Error('Leaderboard limit must be between 1 and 25.');
  return Object.entries(entries).filter(([key]) => key.startsWith(guildId + ':' + seasonId + ':'))
    .map(([key, value]) => ({ userId: key.split(':').at(-1), xp: Number.isSafeInteger(value?.xp) ? value.xp : 0 }))
    .filter(item => item.xp > 0).sort((a, b) => b.xp - a.xp || a.userId.localeCompare(b.userId)).slice(0, limit);
}
