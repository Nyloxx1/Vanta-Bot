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
