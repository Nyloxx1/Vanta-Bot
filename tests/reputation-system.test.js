import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REPUTATION_GIVER_COOLDOWN_MS,
  REPUTATION_PAIR_COOLDOWN_MS,
  validateReputationGive,
  getReputationCooldown,
  countReputation,
  buildReputationLeaderboard,
} from '../src/lib/reputation-system.js';

const now = Date.parse('2026-12-28T00:00:00Z');
const entry = (guildId, giverId, targetId, createdAt = now) => ({ guildId, giverId, targetId, reason: 'Helpful teammate', createdAt });

test('reputation endorsements validate identity and reason', () => {
  assert.deepEqual(validateReputationGive({ guildId: 'g1', giverId: 'u1', targetId: 'u2', reason: 'Helpful teammate', now }), {
    guildId: 'g1', giverId: 'u1', targetId: 'u2', reason: 'Helpful teammate', createdAt: now,
  });
  assert.throws(() => validateReputationGive({ guildId: 'g1', giverId: 'u1', targetId: 'u1', reason: 'Nice', now }), /yourself/);
  assert.throws(() => validateReputationGive({ guildId: 'g1', giverId: 'u1', targetId: 'u2', reason: 'x', now }), /3 and 120/);
});

test('a giver can endorse once per 24 hours and the same pair once per 30 days', () => {
  const entries = [entry('g1', 'u1', 'u2')];
  assert.equal(getReputationCooldown(entries, 'u1', 'u3', now + 1000).allowed, false);
  assert.equal(getReputationCooldown(entries, 'u1', 'u3', now + REPUTATION_GIVER_COOLDOWN_MS + 1).allowed, true);
  const pair = getReputationCooldown(entries, 'u1', 'u2', now + REPUTATION_GIVER_COOLDOWN_MS + 1);
  assert.equal(pair.allowed, false);
  assert.equal(pair.remaining, REPUTATION_PAIR_COOLDOWN_MS - REPUTATION_GIVER_COOLDOWN_MS - 1);
});

test('reputation totals are isolated by guild and member', () => {
  const entries = [entry('g1', 'a', 'b'), entry('g1', 'c', 'b'), entry('g2', 'a', 'b')];
  assert.equal(countReputation(entries, 'g1', 'b'), 2);
  assert.equal(countReputation(entries, 'g2', 'b'), 1);
});

test('leaderboard excludes private members and sorts deterministically', () => {
  const entries = [entry('g1', 'a', 'b'), entry('g1', 'c', 'b'), entry('g1', 'a', 'd'), entry('g2', 'a', 'x')];
  assert.deepEqual(buildReputationLeaderboard(entries, { 'g1:d': 'private' }, 'g1'), [{ userId: 'b', reputation: 2 }]);
  assert.throws(() => buildReputationLeaderboard(entries, {}, 'g1', 0), /between 1 and 25/);
});
