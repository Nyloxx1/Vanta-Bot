import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSeason, isSeasonActive, getSeasonTier, buildSeasonLeaderboard } from '../src/lib/season-system.js';
test('season configuration validates names and date ranges', () => {
  assert.deepEqual(validateSeason({ name: 'Winter Clash', startsAt: 100, endsAt: 200 }), { name: 'Winter Clash', startsAt: 100, endsAt: 200 });
  assert.throws(() => validateSeason({ name: 'x', startsAt: 100, endsAt: 200 }), /3–40/);
  assert.throws(() => validateSeason({ name: 'Season', startsAt: 200, endsAt: 100 }), /dates are invalid/);
});
test('season boundaries include start and exclude end', () => {
  const season = { startsAt: 100, endsAt: 200 };
  assert.equal(isSeasonActive(season, 100), true); assert.equal(isSeasonActive(season, 199), true); assert.equal(isSeasonActive(season, 200), false);
});
test('season tiers and leaderboards are deterministic and guild scoped', () => {
  assert.equal(getSeasonTier(1499).id, 'bronze'); assert.equal(getSeasonTier(3000).id, 'gold');
  const entries = { 'g1:s1:u1': { xp: 100 }, 'g1:s1:u2': { xp: 300 }, 'g2:s1:u3': { xp: 900 } };
  assert.deepEqual(buildSeasonLeaderboard(entries, 'g1', 's1'), [{ userId: 'u2', xp: 300 }, { userId: 'u1', xp: 100 }]);
});
