import { getModuleSettingsSchema, readSettingValue, parseSettingValue } from '../core/module-registry/settings.js';

export const CONFIG_BACKUP_KIND = 'vanta-config-backup';
export const CONFIG_BACKUP_VERSION = 1;
const PORTABLE_TYPES = new Set(['boolean', 'integer']);
const MAX_OPERATIONS = 100;

export function createConfigurationBackup(settings, exportedAt = new Date().toISOString()) {
  const modules = {};
  const omitted = [];
  for (const moduleId of ['security', 'server-management', 'community', 'progression']) {
    const definitions = getModuleSettingsSchema(moduleId);
    if (!definitions.length) continue;
    const values = {};
    for (const definition of definitions) {
      if (!PORTABLE_TYPES.has(definition.type)) {
        omitted.push(moduleId + '.' + definition.key);
        continue;
      }
      const value = readSettingValue(settings, definition);
      values[definition.key] = value === undefined ? definition.defaultValue : value;
    }
    if (Object.keys(values).length) modules[moduleId] = values;
  }
  return {
    kind: CONFIG_BACKUP_KIND,
    version: CONFIG_BACKUP_VERSION,
    exportedAt,
    modules,
    portability: {
      omittedSettingCount: omitted.length,
      omittedSettings: omitted,
      note: 'Channel and role IDs are intentionally excluded because Discord resource IDs are server-specific. Configure those settings separately after importing.',
    },
  };
}

export function parseConfigurationBackup(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('The backup must be a JSON object.');
  if (input.kind !== CONFIG_BACKUP_KIND) throw new Error('This is not a VANTA configuration backup.');
  if (input.version !== CONFIG_BACKUP_VERSION) throw new Error('Unsupported VANTA backup version: ' + String(input.version) + '.');
  if (!input.modules || typeof input.modules !== 'object' || Array.isArray(input.modules)) throw new Error('The backup is missing its modules object.');
  const changes = [];
  const seen = new Set();
  for (const [moduleId, values] of Object.entries(input.modules)) {
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Invalid settings for module ' + moduleId + '.');
    const definitions = getModuleSettingsSchema(moduleId);
    if (!definitions.length) throw new Error('Unknown or unsupported module: ' + moduleId + '.');
    for (const [key, value] of Object.entries(values)) {
      const identity = moduleId + '.' + key;
      if (seen.has(identity)) throw new Error('Duplicate setting: ' + identity + '.');
      seen.add(identity);
      const definition = definitions.find(item => item.key === key);
      if (!definition || !PORTABLE_TYPES.has(definition.type)) throw new Error('Unknown or non-portable setting: ' + identity + '.');
      const parsed = parseSettingValue(definition, String(value));
      if (!parsed.valid || (definition.type === 'boolean' && typeof value !== 'boolean') || (definition.type === 'integer' && !Number.isInteger(value))) {
        throw new Error('Invalid value for ' + identity + ': ' + (parsed.error || 'wrong data type') + '.');
      }
      changes.push({ moduleId, key, value: parsed.value });
      if (changes.length > MAX_OPERATIONS) throw new Error('The backup contains too many settings.');
    }
  }
  if (!changes.length) throw new Error('The backup contains no portable settings to import.');
  return changes;
}

export function buildConfigurationImportPreview(currentSettings, changes) {
  const next = structuredClone(currentSettings);
  const preview = [];
  for (const change of changes) {
    const definition = getModuleSettingsSchema(change.moduleId).find(item => item.key === change.key);
    if (!definition || !PORTABLE_TYPES.has(definition.type)) throw new Error('A setting in this backup is no longer supported: ' + change.moduleId + '.' + change.key + '.');
    const previous = definition.path.reduce((value, key) => value?.[key], next);
    let target = next;
    for (const key of definition.path.slice(0, -1)) target = target[key] ??= {};
    target[definition.path.at(-1)] = change.value;
    if (previous !== change.value) preview.push({ ...change, previous });
  }
  if (next.leveling.minXp > next.leveling.maxXp) throw new Error('Import rejected: minimum XP cannot be higher than maximum XP.');
  return { changes: preview, total: changes.length, unchanged: changes.length - preview.length };
}
