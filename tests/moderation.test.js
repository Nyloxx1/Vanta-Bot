import test from 'node:test';
import assert from 'node:assert/strict';
import { moderatorCanAct, isSelfOrBot } from '../src/lib/moderation.js';

function interaction({ actorId = 'mod', ownerId = 'owner', actorRole = 10 } = {}) {
  const roles = new Map([['actor-role', { position: actorRole }]]);
  return {
    user: { id: actorId },
    client: { user: { id: 'bot' } },
    guild: { ownerId, roles: { cache: roles } },
    member: { roles: ['actor-role'] },
  };
}
function target(id, position) {
  return { id, roles: { highest: { position } } };
}

test('moderators can act on members below their highest role', () => {
  assert.equal(moderatorCanAct(interaction(), target('member', 5)), true);
});

test('moderators cannot act on equal or higher roles', () => {
  assert.equal(moderatorCanAct(interaction(), target('member', 10)), false);
  assert.equal(moderatorCanAct(interaction(), target('member', 11)), false);
});

test('server owner can act on non-owner members', () => {
  assert.equal(moderatorCanAct(interaction({ actorId: 'owner', actorRole: 1 }), target('member', 99)), true);
});

test('server owner cannot be targeted', () => {
  assert.equal(moderatorCanAct(interaction(), target('owner', 99)), false);
});

test('self and bot targets are identified', () => {
  const i = interaction();
  assert.equal(isSelfOrBot(i, 'mod'), true);
  assert.equal(isSelfOrBot(i, 'bot'), true);
  assert.equal(isSelfOrBot(i, 'member'), false);
});
