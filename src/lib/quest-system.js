export const QUESTS = {
  daily: [
    { id: 'chat-10', title: 'Say Hello', description: 'Send 10 messages in this server.', action: 'message', target: 10, reward: 100 },
    { id: 'daily-claim', title: 'Collect Your Daily', description: 'Claim your daily V-Coins reward once.', action: 'daily_claim', target: 1, reward: 75 },
    { id: 'work-2', title: 'Clock In', description: 'Complete 2 work shifts.', action: 'work_claim', target: 2, reward: 100 },
  ],
  weekly: [
    { id: 'chat-100', title: 'Community Regular', description: 'Send 100 messages in this server.', action: 'message', target: 100, reward: 600 },
    { id: 'daily-5', title: 'Consistent Collector', description: 'Claim your daily reward 5 times.', action: 'daily_claim', target: 5, reward: 400 },
    { id: 'work-10', title: 'Hard Worker', description: 'Complete 10 work shifts.', action: 'work_claim', target: 10, reward: 500 },
  ],
};

export function getQuestPeriodKey(period, now = Date.now()) {
  const date = new Date(now);
  const day = date.toISOString().slice(0, 10);
  if (period === 'daily') return day;
  if (period !== 'weekly') throw new Error('Unknown quest period.');
  const utcDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = (utcDay.getUTCDay() + 6) % 7;
  utcDay.setUTCDate(utcDay.getUTCDate() - weekday);
  return utcDay.toISOString().slice(0, 10);
}

export function questProgressKey(guildId, userId, period, periodKey, questId) {
  if (![guildId, userId, period, periodKey, questId].every(value => typeof value === 'string' && value)) throw new Error('Invalid quest progress key.');
  return [guildId, userId, period, periodKey, questId].join(':');
}

export function advanceQuestProgress(current, quest, amount = 1) {
  if (!quest || !Number.isSafeInteger(quest.target) || quest.target < 1 || !Number.isSafeInteger(amount) || amount < 1) throw new Error('Invalid quest progress update.');
  const progress = Math.min(quest.target, Math.max(0, Number.isSafeInteger(current?.progress) ? current.progress : 0) + amount);
  return { progress, claimed: current?.claimed === true, completed: progress >= quest.target };
}
