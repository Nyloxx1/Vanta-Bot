import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('AI FAQ usage quotas are limited by guild and member per UTC day', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-ai-quota-'));
  const script = `
    import { loadStore, consumeAIQuota } from './src/lib/store.js';
    await loadStore();
    const first = [];
    for (let i = 0; i < 6; i++) first.push(await consumeAIQuota('guild-a', 'member-a', Date.UTC(2026,11,28)));
    const others = [];
    for (let i = 0; i < 20; i++) others.push(await consumeAIQuota('guild-a', 'member-' + i, Date.UTC(2026,11,28)));
    const nextDay = await consumeAIQuota('guild-a', 'member-a', Date.UTC(2026,11,29));
    process.stdout.write(JSON.stringify({ first, others, nextDay }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.first.filter(item => item.ok).length, 5);
    assert.equal(out.first[5].reason, 'user-limit');
    assert.equal(out.others.filter(item => item.ok).length, 15);
    assert.equal(out.others[19].reason, 'guild-limit');
    assert.equal(out.nextDay.ok, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
