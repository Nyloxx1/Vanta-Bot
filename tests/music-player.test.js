import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFfmpegArgs, formatDuration, shuffleItems } from '../src/lib/music-player.js';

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

test('buildFfmpegArgs configures music-focused stereo Opus output', () => {
  const args = buildFfmpegArgs();
  const option = name => args[args.indexOf(name) + 1];
  assert.equal(option('-ac'), '2');
  assert.equal(option('-ar'), '48000');
  assert.equal(option('-application'), 'audio');
  assert.equal(option('-compression_level'), '10');
  assert.equal(option('-vbr'), 'on');
  assert.equal(option('-b:a'), '160k');
  assert.equal(option('-frame_duration'), '20');
  assert.equal(args.at(-2), 'pipe:1');
});
