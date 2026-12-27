import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('module switches persist per guild and preserve default-on behaviour', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-modules-'));
  const script = `
    import { loadStore, getGuildModuleStates, isGuildModuleEnabled, setGuildModuleEnabled } from './src/lib/store.js';
    await loadStore();
    if (!isGuildModuleEnabled('guild-a', 'moderation')) throw new Error('Modules should remain enabled by default for existing servers.');
    await setGuildModuleEnabled('guild-a', 'moderation', false);
    await setGuildModuleEnabled('guild-b', 'moderation', true);
    const output = {
      a: isGuildModuleEnabled('guild-a', 'moderation'),
      b: isGuildModuleEnabled('guild-b', 'moderation'),
      states: getGuildModuleStates('guild-a')
    };
    process.stdout.write(JSON.stringify(output));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_PATH: join(directory, 'test.sqlite'),
      LEGACY_STORE_PATH: join(directory, 'missing-store.json'),
    },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.a, false);
    assert.equal(output.b, true);
    assert.equal(output.states.moderation, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});


test('module settings persist per guild and configuration history survives normalization', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-module-settings-'));
  const script = `
    import { loadStore, getGuildSettings, setGuildModuleSetting, getModuleSettingHistory } from './src/lib/store.js';
    import { getSettingDefinition, readSettingValue } from './src/core/module-registry/settings.js';
    await loadStore();
    const definition = getSettingDefinition('security', 'automod.enabled');
    await setGuildModuleSetting('guild-a', 'security', definition, true, 'admin-1');
    await setGuildModuleSetting('guild-b', 'security', definition, false, 'admin-2');
    const a = readSettingValue(getGuildSettings('guild-a'), definition);
    const b = readSettingValue(getGuildSettings('guild-b'), definition);
    const history = getModuleSettingHistory('guild-a', 10);
    process.stdout.write(JSON.stringify({ a, b, history }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_PATH: join(directory, 'test.sqlite'),
      LEGACY_STORE_PATH: join(directory, 'missing-store.json'),
    },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout);
    assert.equal(output.a, true);
    assert.equal(output.b, false);
    assert.equal(output.history.length, 1);
    assert.equal(output.history[0].actorId, 'admin-1');
    assert.equal(output.history[0].newValue, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
