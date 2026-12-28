import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('community events persist RSVP, waitlist promotion, attendance and guild isolation', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-events-'));
  const script = `
    import assert from 'node:assert/strict';
    import { loadStore, createCommunityEvent, getCommunityEvent, joinCommunityEvent, leaveCommunityEvent, recordCommunityEventAttendance, cancelCommunityEvent, getDueCommunityEventReminders, markCommunityEventReminderSent } from './src/lib/store.js';
    await loadStore();
    const event = await createCommunityEvent({ guildId: 'guild-a', ownerId: 'host', channelId: 'channel-a', name: 'VANTA Game Night', description: 'Queue up together', startsAt: Date.now() + 120000, capacity: 2, reminderMinutes: 15 });
    assert.ok(event.id.startsWith('EVT-'));
    assert.equal(getCommunityEvent('guild-b', event.id), null);
    assert.equal((await joinCommunityEvent('guild-a', event.id, 'player-1')).waitlisted, false);
    assert.equal((await joinCommunityEvent('guild-a', event.id, 'player-2')).waitlisted, true);
    assert.equal((await joinCommunityEvent('guild-a', event.id, 'player-2')).error, 'already-joined');
    const left = await leaveCommunityEvent('guild-a', event.id, 'player-1');
    assert.equal(left.promoted, 'player-2');
    assert.deepEqual(getCommunityEvent('guild-a', event.id).attendees, ['host', 'player-2']);
    assert.equal((await recordCommunityEventAttendance('guild-a', event.id, 'player-2', true)).event.attendance['player-2'], true);
    assert.equal(getDueCommunityEventReminders(event.startsAt - 15 * 60000 - 1).length, 0);
    assert.equal(getDueCommunityEventReminders(event.startsAt - 15 * 60000).length, 1);
    assert.equal(await markCommunityEventReminderSent('guild-a', event.id), true);
    assert.equal(await markCommunityEventReminderSent('guild-a', event.id), false);
    assert.equal((await cancelCommunityEvent('guild-a', event.id, 'stranger')).error, 'not-owner');
    assert.equal((await cancelCommunityEvent('guild-a', event.id, 'host')).event.status, 'cancelled');
  `;
  try {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, DATABASE_PATH: join(directory, 'events.sqlite') },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
