import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesBlockedWord } from '../src/lib/automod.js';

test('blocked single words match whole words, not substrings', () => {
  assert.equal(matchesBlockedWord('that is spam!', 'spam'), true);
  assert.equal(matchesBlockedWord('spammer', 'spam'), false);
  assert.equal(matchesBlockedWord('notspam', 'spam'), false);
});

test('blocked phrases match across spaces', () => {
  assert.equal(matchesBlockedWord('please stop this bad phrase now', 'bad phrase'), true);
  assert.equal(matchesBlockedWord('badphrases', 'bad phrase'), false);
});

test('blocked words are case insensitive and support Unicode', () => {
  assert.equal(matchesBlockedWord('HELLO WORLD', 'hello'), true);
  assert.equal(matchesBlockedWord('über cool', 'über'), true);
});

test('empty or invalid filter values never match', () => {
  assert.equal(matchesBlockedWord('anything', ''), false);
  assert.equal(matchesBlockedWord(null, 'anything'), false);
});
