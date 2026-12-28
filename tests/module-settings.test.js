import test from 'node:test';
import assert from 'node:assert/strict';
import { getModuleSettingsSchema, getSettingDefinition, parseSettingValue, readSettingValue } from '../src/core/module-registry/settings.js';

test('module settings expose defaults and stable paths for the interactive control panel', () => {
  const security = getModuleSettingsSchema('security');
  assert.ok(security.length > 0);
  assert.ok(security.every(setting => Array.isArray(setting.path) && Object.hasOwn(setting, 'defaultValue')));
  assert.equal(getSettingDefinition('security', 'automod.enabled').defaultValue, false);
  assert.equal(getSettingDefinition('progression', 'leveling.minXp').defaultValue, 15);
});

test('setting parser validates boolean and integer input', () => {
  assert.deepEqual(parseSettingValue(getSettingDefinition('security', 'automod.enabled'), 'yes'), { valid: true, value: true });
  assert.equal(parseSettingValue(getSettingDefinition('progression', 'leveling.maxXp'), '101').valid, false);
  assert.equal(parseSettingValue(getSettingDefinition('progression', 'leveling.maxXp'), '25.5').valid, false);
});

test('setting parser accepts channel and role mentions or numeric IDs', () => {
  const channel = getSettingDefinition('server-management', 'welcomeChannelId');
  const role = getSettingDefinition('server-management', 'autoroleRoleId');
  assert.deepEqual(parseSettingValue(channel, '<#12345678901234567>'), { valid: true, value: '12345678901234567' });
  assert.deepEqual(parseSettingValue(role, '<@&12345678901234567>'), { valid: true, value: '12345678901234567' });
  assert.equal(parseSettingValue(role, 'not-a-role').valid, false);
});

test('security and community modules expose the additional guided setup settings', () => {
  assert.equal(getSettingDefinition('security', 'threatMonitor.enabled').defaultValue, true);
  assert.equal(getSettingDefinition('security', 'threatMonitor.webhookChanges').defaultValue, true);
  assert.equal(getSettingDefinition('server-management', 'verificationChannelId').type, 'channel');
  assert.equal(getSettingDefinition('community', 'applicationReviewChannelId').type, 'channel');
  assert.equal(getSettingDefinition('community', 'communityStaffRoleId').type, 'role');
  assert.equal(getSettingDefinition('community', 'confessionChannelId').type, 'channel');
});

test('readSettingValue resolves nested setting paths', () => {
  assert.equal(readSettingValue({ leveling: { minXp: 18 } }, getSettingDefinition('progression', 'leveling.minXp')), 18);
});
