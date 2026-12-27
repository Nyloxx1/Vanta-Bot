const schemas = {
  security: [
    { key: 'automod.enabled', path: ['automod','enabled'], type: 'boolean', description: 'Enable automatic message filtering.' },
    { key: 'automod.blockInvites', path: ['automod','blockInvites'], type: 'boolean', description: 'Block Discord invite links.' },
    { key: 'automod.maxMentions', path: ['automod','maxMentions'], type: 'integer', min: 1, max: 20, description: 'Maximum user mentions allowed in one message.' },
    { key: 'raidProtection.enabled', path: ['raidProtection','enabled'], type: 'boolean', description: 'Enable join-burst raid protection.' },
    { key: 'raidProtection.threshold', path: ['raidProtection','threshold'], type: 'integer', min: 3, max: 50, description: 'Joins in the configured time window that trigger a raid alert.' },
    { key: 'raidProtection.minimumAccountAgeHours', path: ['raidProtection','minimumAccountAgeHours'], type: 'integer', min: 1, max: 720, description: 'Flag accounts younger than this age during a raid.' },
  ],
  'server-management': [
    { key: 'welcomeChannelId', path: ['welcomeChannelId'], type: 'channel', description: 'Channel used for member welcome messages.' },
    { key: 'logChannelId', path: ['logChannelId'], type: 'channel', description: 'Channel used for moderation and server logs.' },
  ],
  community: [
    { key: 'suggestionsChannelId', path: ['suggestionsChannelId'], type: 'channel', description: 'Channel used for member suggestions.' },
    { key: 'birthdayChannelId', path: ['birthdayChannelId'], type: 'channel', description: 'Channel used for birthday announcements.' },
  ],
  progression: [
    { key: 'leveling.minXp', path: ['leveling','minXp'], type: 'integer', min: 1, max: 100, description: 'Minimum XP awarded per eligible message.' },
    { key: 'leveling.maxXp', path: ['leveling','maxXp'], type: 'integer', min: 1, max: 100, description: 'Maximum XP awarded per eligible message.' },
    { key: 'leveling.cooldownSeconds', path: ['leveling','cooldownSeconds'], type: 'integer', min: 10, max: 3600, description: 'Seconds between XP awards for one member.' },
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
  if (definition.type === 'channel') {
    const value = rawValue.trim().replace(/^<#(\d+)>$/, '$1');
    if (!/^\d{17,20}$/.test(value)) return { valid: false, error: 'Enter a valid channel mention or channel ID.' };
    return { valid: true, value };
  }
  return { valid: false, error: 'This setting type is not supported.' };
}
export function readSettingValue(settings, definition) {
  return definition.path.reduce((value, key) => value?.[key], settings);
}