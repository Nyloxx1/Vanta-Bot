import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeInviteSnapshot, detectUsedInvite } from '../src/lib/invite-tracking.js';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('invite snapshots detect one increased invite counter', () => {
  const before = normalizeInviteSnapshot([
    { code: 'abc', uses: 2, inviter: { id: 'inviter-a' } },
    { code: 'def', uses: 4, inviter: { id: 'inviter-b' } },
  ]);
  const after = normalizeInviteSnapshot([
    { code: 'abc', uses: 3, inviter: { id: 'inviter-a' } },
    { code: 'def', uses: 4, inviter: { id: 'inviter-b' } },
  ]);
  assert.deepEqual(detectUsedInvite(before, after), {
    status: 'matched',
    invite: { code: 'abc', uses: 3, inviterId: 'inviter-a', delta: 1 },
  });
});

test('invite attribution refuses to guess when counters are ambiguous or unchanged', () => {
  const before = normalizeInviteSnapshot([{ code: 'abc', uses: 1 }, { code: 'def', uses: 2 }]);
  assert.equal(detectUsedInvite(before, normalizeInviteSnapshot([{ code: 'abc', uses: 2 }, { code: 'def', uses: 3 }])).status, 'ambiguous');
  assert.equal(detectUsedInvite(before, before).status, 'unknown');
});

test('invite attribution is persistent, idempotent and isolated by guild', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-invites-'));
  const script = `
    import { loadStore, updateInviteTrackingSettings, getInviteTrackingSettings, recordInviteJoin, getInviteLeaderboard, getInviteUserStats } from './src/lib/store.js';
    await loadStore();
    await updateInviteTrackingSettings('guild-a', { enabled: true, logChannelId: '12345678901234567' });
    const first = await recordInviteJoin({ guildId: 'guild-a', memberId: 'member-a', inviterId: 'inviter-a', code: 'abc' });
    const duplicate = await recordInviteJoin({ guildId: 'guild-a', memberId: 'member-a', inviterId: 'inviter-a', code: 'abc' });
    await recordInviteJoin({ guildId: 'guild-a', memberId: 'member-b', ambiguous: true });
    const isolated = getInviteTrackingSettings('guild-b');
    process.stdout.write(JSON.stringify({ first, duplicate, settings: getInviteTrackingSettings('guild-a'), isolated, leaderboard: getInviteLeaderboard('guild-a'), user: getInviteUserStats('guild-a', 'inviter-a') }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.first.duplicate, false);
    assert.equal(out.duplicate.duplicate, true);
    assert.equal(out.settings.inviters['inviter-a'].joins, 1);
    assert.equal(out.settings.unknownJoins, 1);
    assert.equal(out.isolated.enabled, false);
    assert.equal(out.leaderboard[0].inviterId, 'inviter-a');
    assert.equal(out.user.joins, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
