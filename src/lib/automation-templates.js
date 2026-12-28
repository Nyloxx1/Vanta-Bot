export const AUTOMATION_TEMPLATES = Object.freeze([
  {
    id: 'welcome',
    name: 'Welcome new members',
    description: 'A friendly message when someone joins.',
    triggerType: 'member_join',
    message: '👋 Welcome to VANTA Gaming!\n\nMake yourself at home, check out the rules and introduce yourself to the community.',
  },
  {
    id: 'rules',
    name: 'Rules reminder',
    description: 'Reply when someone asks about the rules.',
    triggerType: 'keyword',
    keyword: 'rules',
    message: '📋 Need a refresher? Please read the server rules and help keep VANTA welcoming for everyone.',
  },
  {
    id: 'lfg',
    name: 'Looking for group help',
    description: 'Point members towards LFG when they ask for teammates.',
    triggerType: 'keyword',
    keyword: 'lfg',
    message: '🎮 Looking for teammates? Head to the LFG channel and create a listing with your game, platform and player count.',
  },
  {
    id: 'events',
    name: 'Event announcement',
    description: 'Post a scheduled gaming-night or community event reminder.',
    triggerType: 'scheduled',
    message: '🎮 **VANTA COMMUNITY EVENT**\n\nOur next community gaming session is coming up! Check the event details and get involved.',
  },
  {
    id: 'giveaway',
    name: 'Giveaway help',
    description: 'Direct members to the giveaway channel.',
    triggerType: 'keyword',
    keyword: 'giveaway',
    message: '🎉 Want to enter a giveaway? Check the giveaways channel for active competitions and entry requirements.',
  },
  {
    id: 'staff',
    name: 'Staff applications',
    description: 'Explain where members can find staff applications.',
    triggerType: 'keyword',
    keyword: 'staff application',
    message: '🛡️ Interested in joining the VANTA staff team? Check the staff applications channel for current openings and requirements.',
  },
  {
    id: 'leaderboard',
    name: 'Leaderboard reminder',
    description: 'Encourage members to check their progress.',
    triggerType: 'scheduled',
    message: '🏆 **VANTA LEADERBOARD UPDATE**\n\nCheck the latest rankings and see who is climbing the leaderboard!',
  },
  {
    id: 'community',
    name: 'Daily conversation starter',
    description: 'Post a scheduled prompt to get the community talking.',
    triggerType: 'scheduled',
    message: '💬 **VANTA COMMUNITY QUESTION**\n\nWhat game has kept you playing lately, and what makes it so good?',
  },
]);

export function getAutomationTemplate(templateId) {
  return AUTOMATION_TEMPLATES.find((template) => template.id === templateId) ?? null;
}

export function buildTemplateWorkflow(template, { guildId, ownerId, channelId, message, keyword, runAt }) {
  if (!template) throw new Error('Choose a valid automation template.');
  return {
    guildId,
    ownerId,
    triggerType: template.triggerType,
    keyword: template.triggerType === 'keyword' ? (keyword || template.keyword || '') : '',
    channelId,
    message: (message || template.message).trim(),
    runAt: template.triggerType === 'scheduled' ? runAt : null,
    actionType: 'send_message',
  };
}
