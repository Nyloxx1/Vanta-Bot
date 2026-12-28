import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { hasBypassRole, buildModeratorStats } from '../src/lib/moderation-insights.js';

test('security bypass roles require an exact role match', () => {
  assert.equal(hasBypassRole(['staff-role'], ['member-role', 'staff-role']), true);
  assert.equal(hasBypassRole(['staff-role'], ['staff-role-extra']), false);
  assert.equal(hasBypassRole([], ['staff-role']), false);
});

test('moderator statistics are time-bounded and deterministically grouped', () => {
  const now = Date.parse('2026-12-28T10:00:00.000Z');
  const rows = buildModeratorStats([
    { moderatorId: 'mod-b', type: 'WARN', createdAt: '2026-12-27T10:00:00.000Z' },
    { moderatorId: 'mod-a', type: 'BAN', createdAt: '2026-12-26T10:00:00.000Z' },
    { moderatorId: 'mod-b', type: 'WARN', createdAt: '2026-12-22T10:00:00.000Z' },
    { moderatorId: 'mod-old', type: 'KICK', createdAt: '2026-11-01T10:00:00.000Z' },
    { moderatorId: 'mod-future', type: 'BAN', createdAt: '2026-12-29T10:00:00.000Z' },
  ], now, 7);
  assert.equal(rows.total, 3);
  assert.deepEqual(rows.moderators, [{ moderatorId: 'mod-b', count: 2 }, { moderatorId: 'mod-a', count: 1 }]);
  assert.deepEqual(rows.types, [{ type: 'WARN', count: 2 }, { type: 'BAN', count: 1 }]);
});

test('anti-nuke and threat-monitor bypass roles persist while alert-only is enforced', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-security-'));
  const script = `
    import { loadStore, getGuildSettings, updateGuildSettings } from './src/lib/store.js';
    await loadStore();
    await updateGuildSettings('guild-a', {
      antiNuke: { enabled: true, bypassRoleIds: ['role-1', 'role-1'] },
      threatMonitor: { enabled: true, bypassRoleIds: ['role-2'], alertOnly: false }
    });
    const saved = getGuildSettings('guild-a');
    process.stdout.write(JSON.stringify({ antiNuke: saved.antiNuke, threatMonitor: saved.threatMonitor }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(out.antiNuke.bypassRoleIds, ['role-1']);
    assert.deepEqual(out.threatMonitor.bypassRoleIds, ['role-2']);
    assert.equal(out.antiNuke.alertOnly, true);
    assert.equal(out.threatMonitor.alertOnly, true);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
