import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('starboard entries persist, update and remain isolated by guild', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-starboard-'));
  const script = `
    import { loadStore, saveStarboardEntry, getStarboardEntry, removeStarboardEntry } from './src/lib/store.js';
    await loadStore();
    const first = await saveStarboardEntry({guildId:'guild-a',sourceMessageId:'source-1',sourceChannelId:'channel-a',starboardChannelId:'stars-a',starboardMessageId:'post-1'});
    const firstSnapshot = structuredClone(first);
    const updated = await saveStarboardEntry({guildId:'guild-a',sourceMessageId:'source-1',sourceChannelId:'channel-a',starboardChannelId:'stars-a',starboardMessageId:'post-2'});
    const otherGuild = getStarboardEntry('guild-b','source-1');
    const removed = await removeStarboardEntry('guild-a','source-1');
    const missing = await removeStarboardEntry('guild-a','source-1');
    process.stdout.write(JSON.stringify({firstSnapshot,updated,otherGuild,removed,missing,after:getStarboardEntry('guild-a','source-1')}));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.firstSnapshot.starboardMessageId, 'post-1');
    assert.equal(out.updated.starboardMessageId, 'post-2');
    assert.equal(out.otherGuild, null);
    assert.equal(out.removed.starboardMessageId, 'post-2');
    assert.equal(out.missing, null);
    assert.equal(out.after, null);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
