const COMMAND_NAME = /^[a-z][a-z0-9_-]{1,23}$/;
const MAX_RESPONSE_LENGTH = 1800;
const PLACEHOLDERS = Object.freeze(['user', 'username', 'server', 'channel', 'member_count']);

export function validateCustomCommand(input) {
  if (!input || typeof input !== 'object') return { ok: false, reason: 'input' };
  if (typeof input.name !== 'string' || !COMMAND_NAME.test(input.name.trim().toLowerCase())) return { ok: false, reason: 'name' };
  if (typeof input.response !== 'string' || input.response.trim().length < 1 || input.response.trim().length > MAX_RESPONSE_LENGTH) return { ok: false, reason: 'response' };
  if (/@everyone|@here/i.test(input.response)) return { ok: false, reason: 'mentions' };
  return { ok: true };
}

export function renderCustomCommand(template, context = {}) {
  if (typeof template !== 'string') return '';
  const values = {
    user: String(context.user ?? ''),
    username: String(context.username ?? ''),
    server: String(context.server ?? ''),
    channel: String(context.channel ?? ''),
    member_count: String(context.member_count ?? ''),
  };
  return template.replace(/\{(user|username|server|channel|member_count)\}/g, (_, key) => values[key]).slice(0, MAX_RESPONSE_LENGTH);
}

export { COMMAND_NAME as CUSTOM_COMMAND_NAME, MAX_RESPONSE_LENGTH as CUSTOM_COMMAND_MAX_LENGTH, PLACEHOLDERS as CUSTOM_COMMAND_PLACEHOLDERS };
