import test from 'node:test';
import assert from 'node:assert/strict';
import { getAchievementDefinitions, getProfileAchievements, getAchievementProgress } from '../src/lib/profile-achievements.js';

test('level achievements preserve the original milestones and add higher levels', () => {
  assert.deepEqual(getProfileAchievements(0), []);
  assert.deepEqual(getProfileAchievements(1).map(x => x.id), ['first-level']);
  assert.deepEqual(getProfileAchievements(5).map(x => x.id), ['first-level', 'getting-started']);
  assert.deepEqual(getProfileAchievements(10).map(x => x.id), ['first-level', 'getting-started', 'rising-star']);
  assert.deepEqual(getProfileAchievements(50).map(x => x.id).slice(-1), ['legend']);
  assert.ok(getProfileAchievements(100).some(x => x.id === 'immortal'));
});

test('community, gaming, quest and seasonal achievements unlock from guild-scoped stats', () => {
  const stats = { messages: 1000, lfgCreated: 10, lfgJoined: 10, questsClaimed: 50, reputationReceived: 10 };
  const unlocked = getProfileAchievements(0, stats, 3000).map(item => item.id);
  for (const id of ['hello-world', 'community-pillar', 'party-starter', 'squad-leader', 'good-teammate', 'quest-collector', 'quest-master', 'well-respected', 'season-bronze', 'season-silver', 'season-gold']) {
    assert.ok(unlocked.includes(id), id + ' should unlock');
  }
});

test('achievement progress is capped and invalid stats are treated as zero', () => {
  const progress = getAchievementProgress(4, { messages: 999999, lfgCreated: -1 }, Number.NaN);
  assert.equal(progress.find(item => item.id === 'hello-world').progress, 100);
  assert.equal(progress.find(item => item.id === 'party-starter').progress, 0);
  assert.equal(progress.find(item => item.id === 'season-bronze').progress, 0);
  assert.equal(progress.find(item => item.id === 'first-level').unlocked, true);
});

test('achievement definitions are returned as copies', () => {
  const first = getAchievementDefinitions();
  first[0].name = 'changed';
  assert.equal(getAchievementDefinitions()[0].name, 'First Steps');
});
