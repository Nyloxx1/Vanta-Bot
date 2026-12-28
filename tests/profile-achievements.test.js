import test from 'node:test';
import assert from 'node:assert/strict';
import { getProfileAchievements } from '../src/lib/profile-achievements.js';

test('profile achievements unlock at the correct level milestones', () => {
  assert.deepEqual(getProfileAchievements(0), []);
  assert.deepEqual(getProfileAchievements(1).map(x => x.id), ['first-level']);
  assert.deepEqual(getProfileAchievements(5).map(x => x.id), ['first-level', 'getting-started']);
  assert.deepEqual(getProfileAchievements(10).map(x => x.id), ['first-level', 'getting-started', 'rising-star']);
  assert.deepEqual(getProfileAchievements(25).map(x => x.id), ['first-level', 'getting-started', 'rising-star', 'veteran']);
  assert.deepEqual(getProfileAchievements(50).map(x => x.id), ['first-level', 'getting-started', 'rising-star', 'veteran', 'legend']);
});

test('profile achievements handle invalid levels safely', () => {
  assert.deepEqual(getProfileAchievements(-5), []);
  assert.deepEqual(getProfileAchievements(Number.NaN), []);
  assert.deepEqual(getProfileAchievements(5.9).map(x => x.id), ['first-level', 'getting-started']);
});
