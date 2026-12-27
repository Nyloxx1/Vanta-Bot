const definitions = [
  { id: 'core', name: 'Core', description: 'Help, bot status and essential VANTA commands.', commands: ['help', 'vanta', 'modules', 'ping', 'botinfo'], defaultEnabled: true, alwaysEnabled: true },
  { id: 'server-management', name: 'Server management', description: 'Server configuration, channels, roles, onboarding and voice tools.', commands: ['configure', 'snapshot', 'channels', 'autorole', 'selfroles', 'tempvoice', 'setlogs', 'setwelcome', 'setsuggestions', 'setbirthdays', 'lock', 'unlock', 'slowmode', 'serverinfo', 'serverhealth'], defaultEnabled: true },
  { id: 'moderation', name: 'Moderation', description: 'Warnings, cases, timeouts, kicks, bans and message cleanup.', commands: ['warn', 'warnings', 'clearwarnings', 'timeout', 'untimeout', 'kick', 'ban', 'purge', 'modlogs', 'appeal'], defaultEnabled: true },
  { id: 'security', name: 'Security', description: 'Automod, blocked-word filters and raid protection.', commands: ['automod', 'filterword', 'raidprotection'], defaultEnabled: true },
  { id: 'community', name: 'Community', description: 'Announcements, polls, suggestions, tickets, birthdays and giveaways.', commands: ['announce', 'poll', 'suggest', 'giveaway', 'birthday', 'remind', 'ticket', 'ticket-close'], defaultEnabled: true },
  { id: 'progression', name: 'Progression', description: 'XP, levels, ranks and leaderboards.', commands: ['rank', 'levelconfig', 'leaderboard'], defaultEnabled: true },
  { id: 'economy', name: 'Economy', description: 'Coins, daily rewards, work, trading, shops, inventory and pets.', commands: ['balance', 'daily', 'work', 'pay', 'shop', 'buy', 'inventory', 'pet'], defaultEnabled: true },
  { id: 'gaming', name: 'Gaming', description: 'Find players and organize groups for games.', commands: ['lfg'], defaultEnabled: true },
  { id: 'fun', name: 'Fun', description: 'Lightweight games and entertainment commands.', commands: ['coinflip', 'dice', 'choose', 'rps', 'say', 'avatar', 'userinfo', 'embedbuilder'], defaultEnabled: true },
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
