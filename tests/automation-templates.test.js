import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTOMATION_TEMPLATES, getAutomationTemplate, buildTemplateWorkflow } from '../src/lib/automation-templates.js';

test('automation templates have unique ids and supported triggers', () => {
  const ids = AUTOMATION_TEMPLATES.map(template => template.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const template of AUTOMATION_TEMPLATES) {
    assert.ok(['keyword', 'member_join', 'scheduled'].includes(template.triggerType));
    assert.ok(template.message.length > 0);
    if (template.triggerType === 'keyword') assert.ok(template.keyword.length >= 2);
  }
});

test('template workflow uses defaults and allows message customisation', () => {
  const template = getAutomationTemplate('welcome');
  const defaults = buildTemplateWorkflow(template, { guildId: 'g', ownerId: 'u', channelId: '12345678901234567' });
  assert.equal(defaults.triggerType, 'member_join');
  assert.equal(defaults.message, template.message);
  assert.equal(defaults.actionType, 'send_message');

  const custom = buildTemplateWorkflow(getAutomationTemplate('rules'), {
    guildId: 'g', ownerId: 'u', channelId: '12345678901234567', message: 'Read #server-rules', keyword: 'guidelines',
  });
  assert.equal(custom.message, 'Read #server-rules');
  assert.equal(custom.keyword, 'guidelines');
});

test('scheduled templates preserve supplied time and unknown templates are rejected', () => {
  const runAt = Date.now() + 60_000;
  const scheduled = buildTemplateWorkflow(getAutomationTemplate('events'), {
    guildId: 'g', ownerId: 'u', channelId: '12345678901234567', runAt,
  });
  assert.equal(scheduled.runAt, runAt);
  assert.throws(() => buildTemplateWorkflow(null, {}), /valid automation template/);
});
