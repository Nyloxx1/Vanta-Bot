import test from 'node:test';
import assert from 'node:assert/strict';
import { durationToMs } from '../src/lib/time-input.js';

test('converts minute, hour and day durations to milliseconds', () => {
  assert.equal(durationToMs(5, 'minutes'), 300_000);
  assert.equal(durationToMs(2, 'hours'), 7_200_000);
  assert.equal(durationToMs(3, 'days'), 259_200_000);
});

test('rejects invalid amounts, units and durations over the configured limit', () => {
  assert.equal(durationToMs(0, 'minutes'), null);
  assert.equal(durationToMs(-1, 'hours'), null);
  assert.equal(durationToMs(1.5, 'days'), null);
  assert.equal(durationToMs(1, 'weeks'), null);
  assert.equal(durationToMs(181, 'days', 180), null);
  assert.equal(durationToMs(366, 'days', 365), null);
});
