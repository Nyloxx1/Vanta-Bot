export const AUTOMATION_TRIGGERS = Object.freeze(['keyword', 'member_join', 'scheduled']);
export const AUTOMATION_ACTIONS = Object.freeze(['send_message', 'assign_role']);
export const MAX_AUTOMATIONS_PER_GUILD = 25;
export const MAX_AUTOMATION_RUNS_PER_GUILD_HOUR = 100;
export const AUTOMATION_COOLDOWN_MS = 15_000;

export function validateAutomationWorkflow(input, now = Date.now()) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, reason: 'invalid' };
  if (typeof input.guildId !== 'string' || !input.guildId || typeof input.ownerId !== 'string' || !input.ownerId) return { ok: false, reason: 'owner' };
  if (!AUTOMATION_TRIGGERS.includes(input.triggerType)) return { ok: false, reason: 'trigger' };
  if (!AUTOMATION_ACTIONS.includes(input.actionType)) return { ok: false, reason: 'action' };
  if (input.actionType === 'send_message') {
    if (typeof input.channelId !== 'string' || !/^\d{17,20}$/.test(input.channelId)) return { ok: false, reason: 'channel' };
    if (typeof input.message !== 'string' || input.message.trim().length < 1 || input.message.trim().length > 1800) return { ok: false, reason: 'message' };
    if (/@everyone|@here/i.test(input.message)) return { ok: false, reason: 'mentions' };
  }
  if (input.actionType === 'assign_role') {
    if (input.triggerType !== 'member_join') return { ok: false, reason: 'role-trigger' };
    if (typeof input.roleId !== 'string' || !/^\d{17,20}$/.test(input.roleId)) return { ok: false, reason: 'role' };
  }
  if (input.triggerType === 'keyword' && (typeof input.keyword !== 'string' || input.keyword.trim().length < 2 || input.keyword.trim().length > 80)) return { ok: false, reason: 'keyword' };
  if (input.triggerType === 'scheduled' && (!Number.isFinite(input.runAt) || input.runAt <= now || input.runAt > now + 365 * 24 * 60 * 60 * 1000)) return { ok: false, reason: 'run-at' };
  return { ok: true };
}

export function matchesAutomationTrigger(workflow, event) {
  if (!workflow?.enabled || !event || workflow.guildId !== event.guildId) return false;
  if (workflow.triggerType === 'keyword') {
    return typeof event.content === 'string'
      && event.authorId !== workflow.ownerId
      && event.content.toLocaleLowerCase().includes(workflow.keyword.toLocaleLowerCase());
  }
  if (workflow.triggerType === 'member_join') return event.type === 'member_join';
  if (workflow.triggerType === 'scheduled') return event.type === 'scheduled' && Number.isFinite(workflow.runAt) && workflow.runAt <= event.now;
  return false;
}

export function buildAutomationPreview(workflow) {
  const trigger = workflow.triggerType === 'keyword'
    ? 'When a message contains: "' + workflow.keyword + '"'
    : workflow.triggerType === 'member_join'
      ? 'When a member joins the server'
      : 'At ' + new Date(workflow.runAt).toISOString();
  return {
    trigger,
    action: workflow.actionType === 'assign_role' ? 'Assign role <@&' + workflow.roleId + '> to a joining member' : 'Send a message to channel ' + workflow.channelId,
    message: workflow.message || 'No message action.',
    approval: 'A server manager must explicitly enable this workflow before it can run.',
  };
}
