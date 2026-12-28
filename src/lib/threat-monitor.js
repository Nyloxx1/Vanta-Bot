import { AuditLogEvent } from 'discord.js';

const actionTypes = new Map([
  [AuditLogEvent.RoleCreate, 'role-change'],
  [AuditLogEvent.RoleDelete, 'role-change'],
  [AuditLogEvent.RoleUpdate, 'role-change'],
  [AuditLogEvent.WebhookCreate, 'webhook-change'],
  [AuditLogEvent.WebhookUpdate, 'webhook-change'],
  [AuditLogEvent.WebhookDelete, 'webhook-change'],
  [AuditLogEvent.BotAdd, 'bot-addition'],
]);

export function classifyThreatAuditAction(action) {
  return actionTypes.get(action) ?? null;
}

export function isThreatMonitorEnabledFor(settings, action, actorRoleIds = []) {
  if (!settings || settings.enabled !== true || settings.alertOnly !== true) return false;
  if (Array.isArray(settings.bypassRoleIds) && settings.bypassRoleIds.some(roleId => actorRoleIds.includes(roleId))) return false;\n  const category = classifyThreatAuditAction(action);
  if (!category) return false;
  if (category === 'role-change') return settings.roleChanges === true;
  if (category === 'webhook-change') return settings.webhookChanges === true;
  if (category === 'bot-addition') return settings.botAdditions === true;
  return false;
}

export function formatThreatAlert(entry, actionName) {
  const actor = entry.executorId ? '<@' + entry.executorId + '>' : 'Unknown actor';
  const target = entry.targetId ? '\nTarget: `' + entry.targetId + '`' : '';
  return '🛡️ **VANTA threat monitor**\nAction: **' + actionName + '**\nActor: ' + actor + target + '\nVANTA is alert-only. No roles, webhooks or members were changed.';
}
