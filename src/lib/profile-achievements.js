const definitions = [
  { id: 'first-level', name: 'First Steps', emoji: '🌱', description: 'Reach level 1.', category: 'Progression', type: 'level', target: 1 },
  { id: 'getting-started', name: 'Getting Started', emoji: '⭐', description: 'Reach level 5.', category: 'Progression', type: 'level', target: 5 },
  { id: 'rising-star', name: 'Rising Star', emoji: '🚀', description: 'Reach level 10.', category: 'Progression', type: 'level', target: 10 },
  { id: 'veteran', name: 'Veteran', emoji: '🏆', description: 'Reach level 25.', category: 'Progression', type: 'level', target: 25 },
  { id: 'legend', name: 'Legend', emoji: '👑', description: 'Reach level 50.', category: 'Progression', type: 'level', target: 50 },
  { id: 'mythic', name: 'Mythic', emoji: '💎', description: 'Reach level 75.', category: 'Progression', type: 'level', target: 75 },
  { id: 'immortal', name: 'Immortal', emoji: '🌌', description: 'Reach level 100.', category: 'Progression', type: 'level', target: 100 },
  { id: 'hello-world', name: 'Hello, World', emoji: '💬', description: 'Earn XP from 100 messages.', category: 'Community', type: 'messages', target: 100 },
  { id: 'community-pillar', name: 'Community Pillar', emoji: '🗣️', description: 'Earn XP from 1,000 messages.', category: 'Community', type: 'messages', target: 1000 },
  { id: 'party-starter', name: 'Party Starter', emoji: '🎮', description: 'Create your first LFG group.', category: 'Gaming', type: 'lfgCreated', target: 1 },
  { id: 'squad-leader', name: 'Squad Leader', emoji: '🛡️', description: 'Create 10 LFG groups.', category: 'Gaming', type: 'lfgCreated', target: 10 },
  { id: 'good-teammate', name: 'Good Teammate', emoji: '🤝', description: 'Join 10 LFG groups.', category: 'Gaming', type: 'lfgJoined', target: 10 },
  { id: 'quest-collector', name: 'Quest Collector', emoji: '📜', description: 'Claim 10 quest rewards.', category: 'Challenges', type: 'questsClaimed', target: 10 },
  { id: 'quest-master', name: 'Quest Master', emoji: '🧭', description: 'Claim 50 quest rewards.', category: 'Challenges', type: 'questsClaimed', target: 50 },
  { id: 'well-respected', name: 'Well Respected', emoji: '🌟', description: 'Receive 10 reputation endorsements.', category: 'Community', type: 'reputationReceived', target: 10 },
  { id: 'season-bronze', name: 'Bronze Contender', emoji: '🥉', description: 'Earn 500 seasonal XP.', category: 'Seasonal', type: 'seasonXp', target: 500 },
  { id: 'season-silver', name: 'Silver Contender', emoji: '🥈', description: 'Earn 1,500 seasonal XP.', category: 'Seasonal', type: 'seasonXp', target: 1500 },
  { id: 'season-gold', name: 'Gold Contender', emoji: '🥇', description: 'Earn 3,000 seasonal XP.', category: 'Seasonal', type: 'seasonXp', target: 3000 },
];

export function getAchievementDefinitions() {
  return definitions.map(item => ({ ...item }));
}

export function getProfileAchievements(level, stats = {}, seasonXp = 0) {
  const safeLevel = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  const safeStats = stats && typeof stats === 'object' ? stats : {};
  return definitions.filter(item => {
    const value = item.type === 'level' ? safeLevel : item.type === 'seasonXp' ? seasonXp : safeStats[item.type];
    return Number.isFinite(value) && value >= item.target;
  }).map(item => ({ ...item }));
}

export function getAchievementProgress(level, stats = {}, seasonXp = 0) {
  const safeLevel = Number.isFinite(level) ? Math.max(0, Math.floor(level)) : 0;
  const safeStats = stats && typeof stats === 'object' ? stats : {};
  return definitions.map(item => {
    const raw = item.type === 'level' ? safeLevel : item.type === 'seasonXp' ? seasonXp : safeStats[item.type];
    const progress = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    return { ...item, progress: Math.min(item.target, progress), unlocked: progress >= item.target };
  });
}
