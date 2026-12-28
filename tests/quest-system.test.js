import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTS, getQuestPeriodKey, questProgressKey, advanceQuestProgress } from '../src/lib/quest-system.js';

test('daily and weekly quest periods use UTC and start weeks on Monday', () => {
  assert.equal(getQuestPeriodKey('daily', Date.parse('2026-12-28T23:59:00Z')), '2026-12-28');
  assert.equal(getQuestPeriodKey('weekly', Date.parse('2026-12-30T12:00:00Z')), '2026-12-28');
  assert.equal(getQuestPeriodKey('weekly', Date.parse('2027-01-03T12:00:00Z')), '2026-12-28');
  assert.equal(getQuestPeriodKey('weekly', Date.parse('2027-01-04T00:00:00Z')), '2027-01-04');
  assert.throws(() => getQuestPeriodKey('monthly'), /Unknown/);
});

test('quest progress is guild, member, period and quest scoped', () => {
  const key = questProgressKey('g1', 'u1', 'daily', '2026-12-28', 'chat-10');
  assert.equal(key, 'g1:u1:daily:2026-12-28:chat-10');
  assert.notEqual(key, questProgressKey('g2', 'u1', 'daily', '2026-12-28', 'chat-10'));
  assert.notEqual(key, questProgressKey('g1', 'u2', 'daily', '2026-12-28', 'chat-10'));
});

test('progress is capped at target and preserves claim state', () => {
  const quest = QUESTS.daily[0];
  assert.deepEqual(advanceQuestProgress({ progress: 8, claimed: false }, quest, 10), { progress: 10, claimed: false, completed: true });
  assert.deepEqual(advanceQuestProgress({ progress: 2, claimed: true }, quest), { progress: 3, claimed: true, completed: false });
  assert.throws(() => advanceQuestProgress({}, quest, 0), /Invalid/);
});

test('daily and weekly quest templates have unique IDs and positive rewards', () => {
  for (const [period, quests] of Object.entries(QUESTS)) {
    assert.equal(new Set(quests.map(quest => quest.id)).size, quests.length);
    for (const quest of quests) {
      assert.ok(quest.target > 0);
      assert.ok(quest.reward > 0);
      assert.ok(['message', 'daily_claim', 'work_claim'].includes(quest.action));
      assert.ok(period === 'daily' || period === 'weekly');
    }
  }
});
