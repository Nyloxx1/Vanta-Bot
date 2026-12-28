import test from 'node:test';
import assert from 'node:assert/strict';
import { validateLfgPost, canJoinLfgPost } from '../src/lib/lfg.js';
test('LFG post fields are validated', () => {
  assert.equal(validateLfgPost('Rocket League', 'Ranked 2v2', 2), true);
  assert.equal(validateLfgPost('x', 'ok', 2), false);
  assert.equal(validateLfgPost('Apex', 'Squad', 1), false);
  assert.equal(validateLfgPost('Apex', 'Squad', 21), false);
});
test('joining requires an open post, an empty slot and no existing membership', () => {
  const base = { status: 'open', slots: 3, players: ['host', 'friend'] };
  assert.equal(canJoinLfgPost(base, 'new'), true);
  assert.equal(canJoinLfgPost(base, 'host'), false);
  assert.equal(canJoinLfgPost({ ...base, players: ['a', 'b', 'c'] }, 'new'), false);
  assert.equal(canJoinLfgPost({ ...base, status: 'closed' }, 'new'), false);
  assert.equal(canJoinLfgPost({ ...base, expiresAt: 1000 }, 'new', 1000), false);
});

test('LFG expiry is inclusive at the expiry instant', async () => {
  const { isLfgExpired } = await import('../src/lib/lfg.js');
  assert.equal(isLfgExpired({ expiresAt: 1000 }, 999), false);
  assert.equal(isLfgExpired({ expiresAt: 1000 }, 1000), true);
  assert.equal(isLfgExpired({}), false);
});
