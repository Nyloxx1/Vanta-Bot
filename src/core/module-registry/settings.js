const schemas = {
  security: [
    { key: 'automod.enabled', path: ['automod','enabled'], type: 'boolean', defaultValue: false, description: 'Enable automatic message filtering.' },
    { key: 'automod.blockInvites', path: ['automod','blockInvites'], type: 'boolean', defaultValue: false, description: 'Block Discord invite links.' },
    { key: 'automod.maxMentions', path: ['automod','maxMentions'], type: 'integer', min: 1, max: 20, defaultValue: 5, description: 'Maximum user mentions allowed in one message.' },
    { key: 'raidProtection.enabled', path: ['raidProtection','enabled'], type: 'boolean', defaultValue: true, description: 'Enable join-burst raid protection.' },
    { key: 'raidProtection.threshold', path: ['raidProtection','threshold'], type: 'integer', min: 3, max: 50, defaultValue: 8, description: 'Joins in the configured time window that trigger a raid alert.' },
    { key: 'raidProtection.minimumAccountAgeHours', path: ['raidProtection','minimumAccountAgeHours'], type: 'integer', min: 1, max: 720, defaultValue: 24, description: 'Flag accounts younger than this age during a raid.' },
    { key: 'antiNuke.enabled', path: ['antiNuke','enabled'], type: 'boolean', defaultValue: true, description: 'Enable destructive-action detection (alert-only).' },
    { key: 'antiNuke.threshold', path: ['antiNuke','threshold'], type: 'integer', min: 2, max: 10, defaultValue: 3, description: 'Destructive actions by one actor before an alert.' },
    { key: 'antiNuke.windowSeconds', path: ['antiNuke','windowSeconds'], type: 'integer', min: 5, max: 60, defaultValue: 10, description: 'Anti-nuke detection window in seconds.' },
    { key: 'massMentionProtection.enabled', path: ['massMentionProtection','enabled'], type: 'boolean', defaultValue: false, description: 'Enable mass-mention protection.' },
    { key: 'massMentionProtection.maxMentions', path: ['massMentionProtection','maxMentions'], type: 'integer', min: 1, max: 30, defaultValue: 8, description: 'Maximum combined mentions allowed in one message.' },
    { key: 'massMentionProtection.blockEveryone', path: ['massMentionProtection','blockEveryone'], type: 'boolean', defaultValue: true, description: 'Delete messages containing @everyone.' },
    { key: 'massMentionProtection.blockHere', path: ['massMentionProtection','blockHere'], type: 'boolean', defaultValue: true, description: 'Delete messages containing @here.' },
    { key: 'threatMonitor.enabled', path: ['threatMonitor','enabled'], type: 'boolean', defaultValue: true, description: 'Enable alert-only security monitoring.' },
    { key: 'threatMonitor.roleChanges', path: ['threatMonitor','roleChanges'], type: 'boolean', defaultValue: true, description: 'Alert when roles are created, deleted or updated.' },
    { key: 'threatMonitor.webhookChanges', path: ['threatMonitor','webhookChanges'], type: 'boolean', defaultValue: true, description: 'Alert when webhooks are created, updated or deleted.' },
    { key: 'threatMonitor.botAdditions', path: ['threatMonitor','botAdditions'], type: 'boolean', defaultValue: true, description: 'Alert when a bot account joins the server.' },
  ],
  'server-management': [
    { key: 'welcomeChannelId', path: ['welcomeChannelId'], type: 'channel', defaultValue: null, description: 'Channel used for member welcome messages.' },
    { key: 'logChannelId', path: ['logChannelId'], type: 'channel', defaultValue: null, description: 'Channel used for moderation and server logs.' },
    { key: 'autoroleRoleId', path: ['autoroleRoleId'], type: 'role', defaultValue: null, description: 'Role assigned to new members when autorole is enabled.' },
    { key: 'verificationChannelId', path: ['verificationChannelId'], type: 'channel', defaultValue: null, description: 'Channel used by the verification flow.' },
    { key: 'verificationRoleId', path: ['verificationRoleId'], type: 'role', defaultValue: null, description: 'Role granted after successful verification.' },
  ],
  community: [
    { key: 'suggestionsChannelId', path: ['suggestionsChannelId'], type: 'channel', defaultValue: null, description: 'Channel used for member suggestions.' },
    { key: 'birthdayChannelId', path: ['birthdayChannelId'], type: 'channel', defaultValue: null, description: 'Channel used for birthday announcements.' },
    { key: 'applicationApprovedRoleId', path: ['applicationApprovedRoleId'], type: 'role', defaultValue: null, description: 'Role granted after an application is approved.' },
    { key: 'applicationReviewChannelId', path: ['applicationReviewChannelId'], type: 'channel', defaultValue: null, description: 'Private channel used for application review.' },
    { key: 'communityStaffRoleId', path: ['communityStaffRoleId'], type: 'role', defaultValue: null, description: 'Role allowed to review community applications and confessions.' },
    { key: 'confessionReviewChannelId', path: ['confessionReviewChannelId'], type: 'channel', defaultValue: null, description: 'Private channel used for confession review.' },
    { key: 'confessionChannelId', path: ['confessionChannelId'], type: 'channel', defaultValue: null, description: 'Channel where approved anonymous confessions are published.' },
  ],
  progression: [
    { key: 'leveling.minXp', path: ['leveling','minXp'], type: 'integer', min: 1, max: 100, defaultValue: 15, description: 'Minimum XP awarded per eligible message.' },
    { key: 'leveling.maxXp', path: ['leveling','maxXp'], type: 'integer', min: 1, max: 100, defaultValue: 25, description: 'Maximum XP awarded per eligible message.' },
    { key: 'leveling.cooldownSeconds', path: ['leveling','cooldownSeconds'], type: 'integer', min: 10, max: 3600, defaultValue: 60, description: 'Seconds between XP awards for one member.' },
  ],
};

export function getModuleSettingsSchema(moduleId) {
  return (schemas[moduleId] ?? []).map(setting => ({ ...setting, path: [...setting.path] }));
}
export function getSettingDefinition(moduleId, key) {
  return getModuleSettingsSchema(moduleId).find(setting => setting.key === key) ?? null;
}
export function parseSettingValue(definition, rawValue) {
  if (!definition || typeof rawValue !== 'string') return { valid: false, error: 'Unknown setting or invalid value.' };
  if (definition.type === 'boolean') {
    const value = rawValue.trim().toLowerCase();
    if (['true','on','yes'].includes(value)) return { valid: true, value: true };
    if (['false','off','no'].includes(value)) return { valid: true, value: false };
    return { valid: false, error: 'Enter true or false.' };
  }
  if (definition.type === 'integer') {
    if (!/^-?\d+$/.test(rawValue.trim())) return { valid: false, error: 'Enter a whole number.' };
    const value = Number(rawValue);
    if (!Number.isSafeInteger(value) || value < definition.min || value > definition.max) return { valid: false, error: 'Value must be between ' + definition.min + ' and ' + definition.max + '.' };
    return { valid: true, value };
  }
  if (definition.type === 'channel' || definition.type === 'role') {
    const pattern = definition.type === 'channel' ? /^<#(\d+)>$/ : /^<@&(\d+)>$/;
    const value = rawValue.trim().replace(pattern, '$1');
    if (!/^\d{17,20}$/.test(value)) return { valid: false, error: 'Enter a valid ' + definition.type + ' mention or ID.' };
    return { valid: true, value };
  }
  return { valid: false, error: 'This setting type is not supported.' };
}
export function readSettingValue(settings, definition) {
  return definition.path.reduce((value, key) => value?.[key], settings);
}
