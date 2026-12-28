export function hasBypassRole(bypassRoleIds, memberRoleIds) {
  if (!Array.isArray(bypassRoleIds) || !Array.isArray(memberRoleIds)) return false;
  const roles = new Set(memberRoleIds);
  return bypassRoleIds.some(roleId => roles.has(roleId));
}

export function buildModeratorStats(cases, now = Date.now(), days = 30) {
  const safeDays = Math.max(1, Math.min(90, Number.isInteger(days) ? days : 30));
  const cutoff = now - safeDays * 86400000;
  const recent = (Array.isArray(cases) ? cases : []).filter(entry => {
    const timestamp = Date.parse(entry.createdAt);
    return Number.isFinite(timestamp) && timestamp >= cutoff && timestamp <= now;
  });
  const moderators = new Map();
  const types = new Map();
  for (const entry of recent) {
    if (entry.moderatorId) moderators.set(entry.moderatorId, (moderators.get(entry.moderatorId) ?? 0) + 1);
    types.set(entry.type || 'UNKNOWN', (types.get(entry.type || 'UNKNOWN') ?? 0) + 1);
  }
  return {
    days: safeDays,
    total: recent.length,
    moderators: [...moderators].map(([moderatorId, count]) => ({ moderatorId, count }))
      .sort((a, b) => b.count - a.count || a.moderatorId.localeCompare(b.moderatorId)),
    types: [...types].map(([type, count]) => ({ type, count }))
      .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type)),
  };
}
