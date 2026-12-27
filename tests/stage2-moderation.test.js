import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('moderator notes, modmail threads and case references persist safely per guild', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-stage2-'));
  const script = `
    import { loadStore, addModeratorNote, getModeratorNotes, createModmailThread, getOpenModmailThread, getModmailThreadByChannel, closeModmailThread, addCase, getCases, getGuildSettings, updateGuildSettings } from './src/lib/store.js';
    await loadStore();
    const defaults = getGuildSettings('guild-a');
    await updateGuildSettings('guild-a', { antiNuke: { enabled: false, alertOnly: false }, massMentionProtection: { enabled: true, maxMentions: 5 } });
    const configured = getGuildSettings('guild-a');
    const note = await addModeratorNote({ guildId: 'guild-a', userId: 'member-1', moderatorId: 'staff-1', note: 'Follow up after the member appeal.' });
    const notes = getModeratorNotes('guild-a', 'member-1');
    const isolatedNotes = getModeratorNotes('guild-b', 'member-1');
    const opened = await createModmailThread({ guildId: 'guild-a', userId: 'member-1', channelId: 'channel-1', reason: 'I need help with a moderation action.' });
    const openedSnapshot = structuredClone(opened.thread);
    const duplicate = await createModmailThread({ guildId: 'guild-a', userId: 'member-1', channelId: 'channel-2' });
    await closeModmailThread('guild-a', 'channel-1', 'staff-1');
    const closed = getModmailThreadByChannel('guild-a', 'channel-1');
    const noOpenAfterClose = getOpenModmailThread('guild-a', 'member-1');
    const reopened = await createModmailThread({ guildId: 'guild-a', userId: 'member-1', channelId: 'channel-3' });
    const savedCase = await addCase({ guildId: 'guild-a', userId: 'member-1', moderatorId: 'staff-1', type: 'WARN', reason: 'Test', createdAt: new Date().toISOString() });
    const output = { defaults, configured, note, notes, isolatedNotes, opened: { thread: openedSnapshot }, duplicate, closed, noOpenAfterClose, reopened, savedCase, cases: getCases('guild-a') };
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
    assert.equal(output.defaults.antiNuke.enabled, true);
    assert.equal(output.defaults.antiNuke.alertOnly, true);
    assert.equal(output.defaults.massMentionProtection.enabled, false);
    assert.equal(output.configured.antiNuke.enabled, false);
    assert.equal(output.configured.antiNuke.alertOnly, true);
    assert.equal(output.configured.massMentionProtection.maxMentions, 5);
    assert.equal(output.notes.length, 1);
    assert.equal(output.isolatedNotes.length, 0);
    assert.match(output.note.id, /^NOTE-[A-F0-9]{8}$/);
    assert.equal(output.opened.thread.status, 'open');
    assert.equal(output.opened.thread.reason, 'I need help with a moderation action.');
    assert.equal(output.duplicate.error, 'already-open');
    assert.equal(output.closed.status, 'closed');
    assert.equal(output.noOpenAfterClose, null);
    assert.equal(output.reopened.thread.status, 'open');
    assert.match(output.savedCase.caseId, /^CASE-[A-F0-9]{8}$/);
    assert.equal(output.cases.length, 1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
