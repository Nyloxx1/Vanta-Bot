import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAutomationWorkflow, matchesAutomationTrigger, buildAutomationPreview } from '../src/lib/automation-system.js';

const base = {
  guildId: '123456789012345678',
  ownerId: '234567890123456789',
  triggerType: 'keyword',
  actionType: 'send_message',
  channelId: '123456789012345678',
  message: 'Welcome to VANTA',
  keyword: 'hello',
};

test('automation workflows validate only allowlisted triggers and message actions', () => {
  assert.deepEqual(validateAutomationWorkflow(base), { ok: true });
  assert.equal(validateAutomationWorkflow({ ...base, actionType: 'execute_code' }).reason, 'action');
  assert.equal(validateAutomationWorkflow({ ...base, ownerId: '' }).reason, 'owner');
  assert.equal(validateAutomationWorkflow({ ...base, triggerType: 'unknown' }).reason, 'trigger');
  assert.equal(validateAutomationWorkflow({ ...base, channelId: 'not-a-channel' }).reason, 'channel');
  assert.equal(validateAutomationWorkflow({ ...base, message: '@everyone welcome' }).reason, 'mentions');
  assert.equal(validateAutomationWorkflow({ ...base, keyword: 'x' }).reason, 'keyword');
});

test('scheduled workflows require a future timestamp within one year', () => {
  const now = 1_800_000_000_000;
  assert.equal(validateAutomationWorkflow({ ...base, triggerType: 'scheduled', runAt: now + 60_000 }, now).ok, true);
  assert.equal(validateAutomationWorkflow({ ...base, triggerType: 'scheduled', runAt: now }, now).reason, 'run-at');
  assert.equal(validateAutomationWorkflow({ ...base, triggerType: 'scheduled', runAt: now + 366 * 86400000 }, now).reason, 'run-at');
});

test('keyword triggers are guild-scoped, case-insensitive and ignore the workflow owner', () => {
  const workflow = { ...base, guildId: 'guild-a', ownerId: 'owner', enabled: true };
  assert.equal(matchesAutomationTrigger(workflow, { guildId: 'guild-a', content: 'HELLO everyone', authorId: 'member' }), true);
  assert.equal(matchesAutomationTrigger(workflow, { guildId: 'guild-b', content: 'hello', authorId: 'member' }), false);
  assert.equal(matchesAutomationTrigger(workflow, { guildId: 'guild-a', content: 'hello', authorId: 'owner' }), false);
  assert.equal(matchesAutomationTrigger({ ...workflow, enabled: false }, { guildId: 'guild-a', content: 'hello', authorId: 'member' }), false);
});

test('member join and scheduled triggers match only their event type', () => {
  const join = { guildId: 'g', triggerType: 'member_join', enabled: true };
  assert.equal(matchesAutomationTrigger(join, { guildId: 'g', type: 'member_join' }), true);
  assert.equal(matchesAutomationTrigger(join, { guildId: 'g', type: 'scheduled', now: Date.now() }), false);
  const scheduled = { guildId: 'g', triggerType: 'scheduled', enabled: true, runAt: 100 };
  assert.equal(matchesAutomationTrigger(scheduled, { guildId: 'g', type: 'scheduled', now: 99 }), false);
  assert.equal(matchesAutomationTrigger(scheduled, { guildId: 'g', type: 'scheduled', now: 100 }), true);
});

test('dry-run preview describes actions but never executes them', () => {
  const preview = buildAutomationPreview({ ...base, runAt: null });
  assert.match(preview.trigger, /hello/);
  assert.match(preview.action, /Send a message/);
  assert.match(preview.approval, /explicitly enable/);
});


test('assign_role automation is limited to member joins and requires a valid role', () => {
  const roleWorkflow = {
    guildId: base.guildId, ownerId: base.ownerId, triggerType: 'member_join',
    actionType: 'assign_role', roleId: '345678901234567890',
  };
  assert.deepEqual(validateAutomationWorkflow(roleWorkflow), { ok: true });
  assert.equal(validateAutomationWorkflow({ ...roleWorkflow, triggerType: 'keyword' }).reason, 'role-trigger');
  assert.equal(validateAutomationWorkflow({ ...roleWorkflow, roleId: 'bad' }).reason, 'role');
  assert.match(buildAutomationPreview(roleWorkflow).action, /Assign role/);
});
