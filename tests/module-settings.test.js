import test from 'node:test';
import assert from 'node:assert/strict';
import { getModuleSettingsSchema, getSettingDefinition, parseSettingValue, readSettingValue } from '../src/core/module-registry/settings.js';

test('module setting schemas expose unique keys and valid paths', () => {
  for (const moduleId of ['security','server-management','community','progression']) {
    const schema = getModuleSettingsSchema(moduleId);
    assert.equal(new Set(schema.map(setting => setting.key)).size, schema.length);
    for (const setting of schema) {
      assert.ok(setting.path.length > 0);
      assert.ok(['boolean','integer','channel'].includes(setting.type));
    }
  }
});

test('boolean settings accept explicit true and false values', () => {
  const definition = getSettingDefinition('security','automod.enabled');
  assert.deepEqual(parseSettingValue(definition,'true'), { valid: true, value: true });
  assert.deepEqual(parseSettingValue(definition,'off'), { valid: true, value: false });
  assert.equal(parseSettingValue(definition,'maybe').valid, false);
});

test('integer settings enforce whole-number bounds', () => {
  const definition = getSettingDefinition('security','automod.maxMentions');
  assert.deepEqual(parseSettingValue(definition,'8'), { valid: true, value: 8 });
  assert.equal(parseSettingValue(definition,'0').valid, false);
  assert.equal(parseSettingValue(definition,'21').valid, false);
  assert.equal(parseSettingValue(definition,'2.5').valid, false);
});

test('channel settings accept a channel mention or snowflake only', () => {
  const definition = getSettingDefinition('server-management','welcomeChannelId');
  assert.deepEqual(parseSettingValue(definition,'12345678901234567'), { valid: true, value: '12345678901234567' });
  assert.deepEqual(parseSettingValue(definition,'<#12345678901234567>'), { valid: true, value: '12345678901234567' });
  assert.equal(parseSettingValue(definition,'#welcome').valid, false);
});

test('setting readers follow registered paths and unknown settings are rejected', () => {
  const definition = getSettingDefinition('security','raidProtection.threshold');
  assert.equal(readSettingValue({ raidProtection: { threshold: 12 } }, definition), 12);
  assert.equal(getSettingDefinition('security','unregistered.path'), null);
});
