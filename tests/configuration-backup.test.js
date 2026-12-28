import test from 'node:test';
import assert from 'node:assert/strict';
import { createConfigurationBackup, parseConfigurationBackup, buildConfigurationImportPreview } from '../src/lib/configuration-backup.js';

const settings = {
  automod: { enabled: true, blockInvites: false, maxMentions: 7 },
  raidProtection: { enabled: true, threshold: 9, minimumAccountAgeHours: 36 },
  antiNuke: { enabled: true, threshold: 3, windowSeconds: 10 },
  massMentionProtection: { enabled: false, maxMentions: 8, blockEveryone: true, blockHere: true },
  leveling: { minXp: 20, maxXp: 30, cooldownSeconds: 90 },
  welcomeChannelId: '12345678901234567',
};

test('configuration backup exports portable settings and excludes server-specific IDs', () => {
  const backup = createConfigurationBackup(settings, '2026-12-28T00:00:00.000Z');
  assert.equal(backup.kind, 'vanta-config-backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.modules.security['automod.enabled'], true);
  assert.equal(backup.modules.progression['leveling.minXp'], 20);
  assert.equal(JSON.stringify(backup).includes('12345678901234567'), false);
  assert.ok(backup.portability.omittedSettings.includes('server-management.welcomeChannelId'));
});

test('configuration backup parser rejects unknown, non-portable and malformed values', () => {
  assert.throws(() => parseConfigurationBackup({ kind: 'wrong', version: 1, modules: {} }), /not a VANTA/);
  assert.throws(() => parseConfigurationBackup({ kind: 'vanta-config-backup', version: 99, modules: {} }), /Unsupported/);
  assert.throws(() => parseConfigurationBackup({ kind: 'vanta-config-backup', version: 1, modules: { security: { 'unknown.setting': true } } }), /Unknown or non-portable/);
  assert.throws(() => parseConfigurationBackup({ kind: 'vanta-config-backup', version: 1, modules: { security: { 'automod.enabled': 'yes' } } }), /Invalid value/);
  assert.throws(() => parseConfigurationBackup({ kind: 'vanta-config-backup', version: 1, modules: { 'server-management': { welcomeChannelId: '12345678901234567' } } }), /Unknown or non-portable/);
});

test('import preview reports only changes and rejects invalid cross-setting combinations', () => {
  const changes = parseConfigurationBackup({
    kind: 'vanta-config-backup', version: 1,
    modules: { progression: { 'leveling.minXp': 25, 'leveling.maxXp': 35 } },
  });
  const preview = buildConfigurationImportPreview(settings, changes);
  assert.equal(preview.changes.length, 2);
  assert.equal(preview.unchanged, 0);
  assert.throws(() => buildConfigurationImportPreview(settings, [
    { moduleId: 'progression', key: 'leveling.minXp', value: 40 },
    { moduleId: 'progression', key: 'leveling.maxXp', value: 30 },
  ]), /minimum XP/);
});
