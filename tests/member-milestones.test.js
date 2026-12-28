import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('member anniversaries are guild-scoped, due once per year and restart-safe', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-member-milestones-'));
  const script = `
    import { loadStore, recordMemberMilestoneJoin, getDueMemberAnniversaries, markMemberAnniversaryAnnounced } from './src/lib/store.js';
    await loadStore();
    await recordMemberMilestoneJoin('guild-a', 'member-a', '2024-12-28T10:00:00.000Z');
    await recordMemberMilestoneJoin('guild-b', 'member-a', '2024-12-28T10:00:00.000Z');
    const due = getDueMemberAnniversaries(new Date('2026-12-28T12:00:00.000Z'));
    await markMemberAnniversaryAnnounced('guild-a', 'member-a', 2);
    const afterMark = getDueMemberAnniversaries(new Date('2026-12-28T12:00:00.000Z'));
    await recordMemberMilestoneJoin('guild-a', 'member-a', '2026-12-28T10:00:00.000Z');
    const afterRejoin = getDueMemberAnniversaries(new Date('2027-12-28T12:00:00.000Z'));
    process.stdout.write(JSON.stringify({ due, afterMark, afterRejoin }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(out.due.map(item => [item.guildId, item.years]), [['guild-a', 2], ['guild-b', 2]]);
    assert.deepEqual(out.afterMark.map(item => item.guildId), ['guild-b']);
    assert.deepEqual(out.afterRejoin.map(item => [item.guildId, item.years]), [['guild-a', 1], ['guild-b', 3]]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('leap-day join anniversaries are celebrated on February 28 in non-leap years', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-member-milestones-leap-'));
  const script = `
    import { loadStore, recordMemberMilestoneJoin, getDueMemberAnniversaries } from './src/lib/store.js';
    await loadStore();
    await recordMemberMilestoneJoin('guild-a', 'member-leap', '2024-02-29T10:00:00.000Z');
    process.stdout.write(JSON.stringify({
      feb28: getDueMemberAnniversaries(new Date('2025-02-28T12:00:00.000Z')),
      mar1: getDueMemberAnniversaries(new Date('2025-03-01T12:00:00.000Z')),
    }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.feb28.length, 1);
    assert.equal(out.feb28[0].years, 1);
    assert.equal(out.mar1.length, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
