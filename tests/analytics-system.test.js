import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_ANALYTICS_RETENTION_DAYS,
  validateAnalyticsRetention,
  calculateServerHealthScore,
  getUtcDay,
} from '../src/lib/analytics-system.js';

test('analytics retention is limited to 7 through 90 whole days', () => {
  assert.equal(DEFAULT_ANALYTICS_RETENTION_DAYS, 30);
  assert.equal(validateAnalyticsRetention(7), true);
  assert.equal(validateAnalyticsRetention(90), true);
  assert.equal(validateAnalyticsRetention(6), false);
  assert.equal(validateAnalyticsRetention(91), false);
  assert.equal(validateAnalyticsRetention(30.5), false);
});

test('server health score is bounded and penalises configuration issues', () => {
  assert.equal(calculateServerHealthScore(), 100);
  assert.equal(calculateServerHealthScore({ warnings: 2, missingPermissions: 1 }), 72);
  assert.equal(calculateServerHealthScore({ warnings: 100 }), 0);
});

test('activity dates are stored as UTC calendar days', () => {
  assert.equal(getUtcDay(Date.parse('2026-12-28T23:30:00-08:00')), '2026-12-29');
});
