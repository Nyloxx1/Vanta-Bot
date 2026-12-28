import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTeamDetails, validateTournamentSize, buildTournamentBracket, reportMatchResult, confirmMatchResult } from '../src/lib/gaming-system.js';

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

test('match results require the opponent to confirm before advancing', () => {
  const matches = buildTournamentBracket('CUP-ABC123', ['a', 'b', 'c', 'd']);
  const reported = reportMatchResult(matches, 'R1-M1', 'a', 'a');
  assert.equal(reported.error, undefined);
  assert.equal(matches[0].pendingResult, null, 'reporting must not mutate the original bracket');
  assert.equal(confirmMatchResult(reported.matches, 'R1-M1', 'a').error, 'not-opponent');
  const confirmed = confirmMatchResult(reported.matches, 'R1-M1', 'b');
  assert.equal(confirmed.winnerId, 'a');
  assert.equal(confirmed.completed, false);
  assert.equal(confirmed.matches.find(match => match.id === 'R2-M1').player1, 'a');
});

test('final match confirmation completes the tournament and invalid results are rejected', () => {
  let matches = buildTournamentBracket('CUP-ABC123', ['a', 'b', 'c', 'd']);
  assert.equal(reportMatchResult(matches, 'R1-M1', 'outsider', 'a').error, 'invalid-match');
  let result = reportMatchResult(matches, 'R1-M1', 'a', 'a');
  matches = confirmMatchResult(result.matches, 'R1-M1', 'b').matches;
  result = reportMatchResult(matches, 'R1-M2', 'c', 'c');
  matches = confirmMatchResult(result.matches, 'R1-M2', 'd').matches;
  result = reportMatchResult(matches, 'R2-M1', 'a', 'a');
  const final = confirmMatchResult(result.matches, 'R2-M1', 'c');
  assert.equal(final.completed, true);
  assert.equal(final.winnerId, 'a');
});
