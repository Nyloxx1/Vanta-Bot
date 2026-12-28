import test from 'node:test';
import assert from 'node:assert/strict';
import { canRemoveModeratorNote, filterModerationCases, softDeleteModeratorNote } from '../src/lib/moderation-records.js';

test('moderator note removal is limited to its author or a Manage Server moderator', () => {
  const note = { moderatorId: 'staff-a' };
  assert.equal(canRemoveModeratorNote(note, 'staff-a'), true);
  assert.equal(canRemoveModeratorNote(note, 'staff-b'), false);
  assert.equal(canRemoveModeratorNote(note, 'staff-b', true), true);
  assert.equal(canRemoveModeratorNote({ ...note, deletedAt: '2026-12-28T00:00:00.000Z' }, 'staff-a'), false);
  assert.equal(canRemoveModeratorNote(null, 'staff-a', true), false);
});

test('moderation case filters are guild-input scoped, composable and newest first', () => {
  const rows = [
    { caseId: 'CASE-AAAA1111', userId: 'u1', moderatorId: 'm1', type: 'WARN', reason: 'Spam links', createdAt: '2026-01-01T00:00:00.000Z' },
    { caseId: 'CASE-BBBB2222', userId: 'u2', moderatorId: 'm1', type: 'BAN', reason: 'Repeated spam', createdAt: '2026-01-03T00:00:00.000Z' },
    { caseId: 'CASE-CCCC3333', userId: 'u1', moderatorId: 'm2', type: 'TIMEOUT', reason: 'Abuse', createdAt: '2026-01-02T00:00:00.000Z' },
  ];
  assert.deepEqual(filterModerationCases(rows, { userId: 'u1' }).map(x => x.caseId), ['CASE-CCCC3333', 'CASE-AAAA1111']);
  assert.deepEqual(filterModerationCases(rows, { moderatorId: 'm1', search: 'spam' }).map(x => x.caseId), ['CASE-BBBB2222', 'CASE-AAAA1111']);
  assert.deepEqual(filterModerationCases(rows, { caseId: 'case-bbbb2222', type: 'BAN' }).map(x => x.caseId), ['CASE-BBBB2222']);
});

test('soft-deleting a note preserves its content and records who removed it', () => {
  const note = { id: 'NOTE-ABCD1234', moderatorId: 'staff-a', note: 'Private context' };
  const result = softDeleteModeratorNote(note, 'staff-a', false, '2026-12-28T00:00:00.000Z');
  assert.deepEqual(result, { noteId: 'NOTE-ABCD1234', deletedAt: '2026-12-28T00:00:00.000Z' });
  assert.equal(note.note, 'Private context');
  assert.equal(note.deletedBy, 'staff-a');
  assert.equal(softDeleteModeratorNote(note, 'staff-a').error, 'not-found');
});
