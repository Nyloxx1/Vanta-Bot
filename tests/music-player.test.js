import test from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, shuffleItems } from '../src/lib/music-player.js';

test('formatDuration formats short and long tracks', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(formatDuration(-1), '?:??');
});

test('shuffleItems returns a shuffled copy without mutating the input', () => {
  const source = [1, 2, 3, 4];
  const shuffled = shuffleItems(source, () => 0);
  assert.deepEqual(source, [1, 2, 3, 4]);
  assert.deepEqual(shuffled, [2, 3, 4, 1]);
  assert.deepEqual([...shuffled].sort(), source);
});

test('shuffleItems handles empty and single-item queues', () => {
  assert.deepEqual(shuffleItems([]), []);
  assert.deepEqual(shuffleItems(['one']), ['one']);
});
