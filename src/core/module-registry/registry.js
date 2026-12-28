const definitions = [
  { id: 'core', name: 'Core', description: 'Essential VANTA commands and bot information.', commands: ['help', 'vanta', 'modules', 'bot', 'ping', 'botinfo', 'permissions'], defaultEnabled: true, alwaysEnabled: true },
  { id: 'server-management', name: 'Server management', description: 'Server configuration, channels, roles, onboarding and utilities.', commands: ['configure', 'snapshot', 'channels', 'server', 'selfroles', 'tempvoice', 'lock', 'unlock', 'slowmode', 'serverinfo', 'serverhealth', 'autorole', 'rolemanager', 'setlogs', 'setwelcome', 'setsuggestions', 'setbirthdays', 'customcommand'], defaultEnabled: true },
  { id: 'moderation', name: 'Moderation', description: 'Warnings, cases, timeouts, kicks, bans and message cleanup.', commands: ['moderation', 'appeal', 'ban', 'kick', 'warn', 'timeout', 'untimeout', 'clearwarnings', 'warnings', 'modlogs', 'modnote', 'modmail', 'modstats', 'purge'], defaultEnabled: true },
  { id: 'security', name: 'Security', description: 'Automod, blocked-word filters and raid protection.', commands: ['security', 'raidprotection', 'automod', 'filterword', 'antinuke', 'massmention', 'threatmonitor'], defaultEnabled: true },
  { id: 'community', name: 'Community', description: 'Applications, anonymous confessions, tickets, announcements, polls, suggestions, birthdays, member milestones, social posts and giveaways.', commands: ['ticket', 'community', 'poll', 'giveaway', 'announce', 'birthday', 'remind', 'suggest', 'application', 'confession', 'starboard', 'event', 'invites', 'milestones', 'social', 'ticket-open', 'ticket-open-internal', 'ticket-close'], defaultEnabled: true },
  { id: 'progression', name: 'Progression', description: 'XP, levels, ranks and leaderboards.', commands: ['levels', 'levelconfig', 'rank', 'leaderboard', 'profile', 'achievements', 'reputation', 'season'], defaultEnabled: true },
  { id: 'economy', name: 'Economy', description: 'Coins, daily rewards, work, shops, inventory and pets.', commands: ['economy', 'balance', 'daily', 'work', 'pay', 'shop', 'buy', 'inventory', 'pet', 'history', 'quests', 'market'], defaultEnabled: true },
  { id: 'gaming', name: 'Gaming', description: 'LFG listings, persistent teams, scrims and tournaments.', commands: ['lfg', 'teams', 'tournament', 'scrim'], defaultEnabled: true },
  { id: 'music', name: 'Music', description: 'Audius catalogue search and voice-channel playback.', commands: ['music'], defaultEnabled: true },
  { id: 'automation', name: 'Automation', description: 'Admin-approved message workflows, scheduled posts and event triggers.', commands: ['automation'], defaultEnabled: true },
  { id: 'analytics', name: 'Analytics', description: 'Opt-in aggregate activity reports, retention controls and server diagnostics.', commands: ['analytics'], defaultEnabled: false },
  { id: 'ai', name: 'AI assistant', description: 'Optional FAQ answers from administrator-approved server knowledge.', commands: ['ai'], defaultEnabled: false },
  { id: 'fun', name: 'Fun', description: 'Games and entertainment commands.', commands: ['fun', 'coinflip', 'dice', 'choose', 'rps', 'say', 'avatar', 'userinfo', 'embedbuilder'], defaultEnabled: true },
];

const byCommand = new Map();
for (const module of definitions) {
  for (const command of module.commands) {
    if (byCommand.has(command)) throw new Error('Command belongs to more than one VANTA module: ' + command);
    byCommand.set(command, module.id);
  }
}

export function listModules() {
  return definitions.map(module => ({ ...module, commands: [...module.commands] }));
}

export function getModule(moduleId) {
  const module = definitions.find(item => item.id === moduleId);
  return module ? { ...module, commands: [...module.commands] } : null;
}

export function getModuleForCommand(commandName) {
  return byCommand.get(commandName) ?? null;
}

export function isAlwaysEnabled(moduleId) {
  return definitions.find(item => item.id === moduleId)?.alwaysEnabled === true;
}
