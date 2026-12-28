import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('starboard excluded channels are stored per guild and can be re-included', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-starboard-exclusions-'));
  const script = `
    import { loadStore, getGuildSettings, updateGuildSettings } from './src/lib/store.js';
    await loadStore();
    await updateGuildSettings('guild-a', { starboardExcludedChannelIds: ['channel-a', 'channel-b'] });
    const first = getGuildSettings('guild-a').starboardExcludedChannelIds;
    await updateGuildSettings('guild-a', { starboardExcludedChannelIds: first.filter(id => id !== 'channel-a') });
    process.stdout.write(JSON.stringify({ after: getGuildSettings('guild-a').starboardExcludedChannelIds, other: getGuildSettings('guild-b').starboardExcludedChannelIds }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(out.after, ['channel-b']);
    assert.deepEqual(out.other, []);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
