import test from 'node:test';
import assert from 'node:assert/strict';
import { createServerSnapshot, summarizeSnapshot, validateSnapshotName, buildSnapshotRestorePreview } from '../src/lib/server-snapshots.js';

const overwrite = { id: 'everyone', type: 0, allow: { bitfield: 1024n }, deny: { bitfield: 2048n } };
function makeGuild() {
  const role = { id: 'role-1', name: 'Member', color: 123, hoist: false, mentionable: false, permissions: { bitfield: 8n }, position: 2, managed: false };
  const managed = { ...role, id: 'managed', managed: true };
  const category = { id: 'cat', name: 'general', type: 4, rawPosition: 0, permissionOverwrites: { cache: new Map([['everyone', overwrite]]) } };
  const channel = { id: 'text', name: 'chat', type: 0, parentId: 'cat', rawPosition: 1, topic: 'hello', nsfw: false, rateLimitPerUser: 3, permissionOverwrites: { cache: new Map([['everyone', overwrite]]) } };
  return { id: 'guild', name: 'Test server', roles: { cache: new Map([['role-1', role], ['managed', managed], ['guild', { ...role, id: 'guild' }]]) }, channels: { cache: new Map([['cat', category], ['text', channel]]) } };
}

test('snapshot names are constrained and predictable', () => {
  assert.equal(validateSnapshotName('backup-1'), true);
  assert.equal(validateSnapshotName('x'), false);
  assert.equal(validateSnapshotName('../bad'), false);
  assert.equal(validateSnapshotName('a'.repeat(33)), false);
});

test('server snapshot captures roles, channels and permission overwrites without managed roles', () => {
  const snapshot = createServerSnapshot(makeGuild(), 'launch', 'user-1', 1234);
  assert.equal(snapshot.guildId, 'guild');
  assert.equal(snapshot.createdAt, 1234);
  assert.equal(snapshot.roles.length, 1);
  assert.equal(snapshot.channels.length, 2);
  assert.equal(snapshot.counts.categories, 1);
  assert.equal(snapshot.channels[1].permissionOverwrites[0].allow, '1024');
  assert.equal(summarizeSnapshot(snapshot).name, 'launch');
});

test('snapshot rejects invalid guild inputs and names', () => {
  assert.throws(() => createServerSnapshot(null, 'valid', 'user'));
  assert.throws(() => createServerSnapshot(makeGuild(), '../invalid', 'user'));
});

test('restore preview reports missing and changed objects while preserving extras', () => {
  const guild = makeGuild();
  const snapshot = createServerSnapshot(guild, 'before-change', 'user-1', 1234);
  const role = guild.roles.cache.get('role-1');
  role.color = 456;
  guild.channels.cache.get('text').topic = 'updated';
  guild.channels.cache.delete('cat');
  guild.channels.cache.set('extra', {
    id: 'extra', name: 'new-channel', type: 0, parentId: null, rawPosition: 5,
    topic: null, nsfw: false, rateLimitPerUser: 0,
    permissionOverwrites: { cache: new Map() },
  });

  const preview = buildSnapshotRestorePreview(guild, snapshot);
  assert.equal(preview.summary.changedRoles, 1);
  assert.equal(preview.summary.changedChannels, 1);
  assert.equal(preview.summary.missingChannels, 1);
  assert.equal(preview.summary.preservedExtraChannels, 1);
  assert.equal(preview.destructiveChanges, 0);
  assert.equal(preview.extraChannels[0].id, 'extra');
});

test('restore preview rejects snapshots from another guild', () => {
  const snapshot = createServerSnapshot(makeGuild(), 'backup', 'user-1');
  assert.throws(() => buildSnapshotRestorePreview({ ...makeGuild(), id: 'another-guild' }, snapshot), /different server/);
});
