import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTeamDetails, validateTournamentSize, buildTournamentBracket } from '../src/lib/gaming-system.js';

test('team details enforce safe names, tags and roster limits', () => {
  assert.equal(validateTeamDetails('Vanta Crew', 'VNT', 10), true);
  assert.equal(validateTeamDetails('ab', 'VNT', 10), false);
  assert.equal(validateTeamDetails('Vanta Crew', 'bad tag', 10), false);
  assert.equal(validateTeamDetails('Vanta Crew', 'VNT', 1), false);
  assert.equal(validateTeamDetails('Vanta Crew', 'VNT', 21), false);
});

test('tournament sizes are limited to supported powers of two', () => {
  for (const size of [4, 8, 16]) assert.equal(validateTournamentSize(size), true);
  for (const size of [2, 6, 12, 32]) assert.equal(validateTournamentSize(size), false);
});

test('single-elimination brackets create every round and correct match counts', () => {
  const bracket = buildTournamentBracket('CUP-ABC123', ['a', 'b', 'c', 'd']);
  assert.equal(bracket.length, 3);
  assert.deepEqual(bracket.filter(match => match.round === 1).map(match => [match.player1, match.player2]), [['a', 'b'], ['c', 'd']]);
  assert.equal(bracket.filter(match => match.round === 2).length, 1);
  assert.throws(() => buildTournamentBracket('CUP-ABC123', ['a', 'b', 'c']));
  assert.throws(() => buildTournamentBracket('CUP-ABC123', ['a', 'a', 'b', 'c']));
});
