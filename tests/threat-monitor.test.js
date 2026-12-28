import test from 'node:test';
import assert from 'node:assert/strict';
import { AuditLogEvent } from 'discord.js';
import { classifyThreatAuditAction, isThreatMonitorEnabledFor, formatThreatAlert } from '../src/lib/threat-monitor.js';

const defaults = { enabled: true, roleChanges: true, webhookChanges: true, botAdditions: true, alertOnly: true };

test('threat monitor classifies sensitive audit-log events', () => {
  assert.equal(classifyThreatAuditAction(AuditLogEvent.RoleCreate), 'role-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.RoleDelete), 'role-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.RoleUpdate), 'role-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.WebhookCreate), 'webhook-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.WebhookUpdate), 'webhook-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.WebhookDelete), 'webhook-change');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.BotAdd), 'bot-addition');
  assert.equal(classifyThreatAuditAction(AuditLogEvent.MemberBanAdd), null);
});

test('threat monitor respects per-category switches and alert-only mode', () => {
  assert.equal(isThreatMonitorEnabledFor(defaults, AuditLogEvent.RoleUpdate), true);\n  assert.equal(isThreatMonitorEnabledFor({ ...defaults, bypassRoleIds: ['trusted-role'] }, AuditLogEvent.RoleUpdate, ['trusted-role']), false);\n  assert.equal(isThreatMonitorEnabledFor({ ...defaults, bypassRoleIds: ['trusted-role'] }, AuditLogEvent.RoleUpdate, ['member-role']), true);
  assert.equal(isThreatMonitorEnabledFor({ ...defaults, roleChanges: false }, AuditLogEvent.RoleUpdate), false);
  assert.equal(isThreatMonitorEnabledFor({ ...defaults, enabled: false }, AuditLogEvent.RoleUpdate), false);
  assert.equal(isThreatMonitorEnabledFor({ ...defaults, alertOnly: false }, AuditLogEvent.RoleUpdate), false);
  assert.equal(isThreatMonitorEnabledFor(defaults, AuditLogEvent.MemberBanAdd), false);
});

test('threat alerts identify the actor and target without pinging anyone', () => {
  const message = formatThreatAlert({ executorId: 'staff-1', targetId: 'role-2' }, 'RoleUpdate');
  assert.match(message, /<@staff-1>/);
  assert.match(message, /role-2/);
  assert.match(message, /alert-only/);
});
