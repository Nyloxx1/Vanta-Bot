export const REPUTATION_GIVER_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const REPUTATION_PAIR_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export function validateReputationGive({ guildId, giverId, targetId, reason, now = Date.now() }) {
  if (![guildId, giverId, targetId].every(value => typeof value === 'string' && value.trim())) {
    throw new Error('A guild, giver and recipient are required.');
  }
  if (giverId === targetId) throw new Error('You cannot give reputation to yourself.');
  if (typeof reason !== 'string' || reason.trim().length < 3 || reason.trim().length > 120) {
    throw new Error('A reputation reason must be between 3 and 120 characters.');
  }
  if (!Number.isFinite(now) || now < 0) throw new Error('Invalid reputation timestamp.');
  return { guildId, giverId, targetId, reason: reason.trim(), createdAt: now };
}

export function getReputationCooldown(entries, giverId, targetId, now = Date.now()) {
  const giverLast = entries.filter(entry => entry.giverId === giverId).reduce((max, entry) => Math.max(max, entry.createdAt), 0);
  const pairLast = entries.filter(entry => entry.giverId === giverId && entry.targetId === targetId).reduce((max, entry) => Math.max(max, entry.createdAt), 0);
  const giverRemaining = Math.max(0, REPUTATION_GIVER_COOLDOWN_MS - (now - giverLast));
  const pairRemaining = Math.max(0, REPUTATION_PAIR_COOLDOWN_MS - (now - pairLast));
  return { allowed: giverRemaining === 0 && pairRemaining === 0, remaining: Math.max(giverRemaining, pairRemaining) };
}

export function countReputation(entries, guildId, userId) {
  return entries.filter(entry => entry.guildId === guildId && entry.targetId === userId).length;
}

export function buildReputationLeaderboard(entries, privacy, guildId, limit = 10) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 25) throw new Error('Leaderboard limit must be between 1 and 25.');
  const totals = new Map();
  for (const entry of entries) {
    if (entry.guildId !== guildId || privacy[guildId + ':' + entry.targetId] === 'private') continue;
    totals.set(entry.targetId, (totals.get(entry.targetId) ?? 0) + 1);
  }
  return [...totals.entries()].map(([userId, reputation]) => ({ userId, reputation }))
    .sort((a, b) => b.reputation - a.reputation || a.userId.localeCompare(b.userId))
    .slice(0, limit);
}
