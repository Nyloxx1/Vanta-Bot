const achievements = [
  { level: 1, id: 'first-level', name: 'First Steps', emoji: '🌱' },
  { level: 5, id: 'getting-started', name: 'Getting Started', emoji: '⭐' },
  { level: 10, id: 'rising-star', name: 'Rising Star', emoji: '🚀' },
  { level: 25, id: 'veteran', name: 'Veteran', emoji: '🏆' },
  { level: 50, id: 'legend', name: 'Legend', emoji: '👑' },
];

export function getProfileAchievements(level) {
  const safeLevel = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  return achievements.filter(item => safeLevel >= item.level).map(item => ({ ...item }));
}
