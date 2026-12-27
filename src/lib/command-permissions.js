import { PermissionFlagsBits } from 'discord.js';

export const PERMISSION_TARGETS = [
  'all', 'help', 'bot', 'vanta', 'modules', 'server', 'server.info', 'server.health',
  'server.autorole', 'server.setlogs', 'server.setwelcome', 'server.setsuggestions', 'server.setbirthdays',
  'server.lock', 'server.unlock', 'server.slowmode', 'configure', 'snapshot',
  'moderation', 'security', 'community', 'community.announce', 'community.birthday',
  'community.remind', 'community.suggest', 'community.poll', 'community.giveaway',
  'ticket', 'ticket.open', 'ticket.close', 'appeal', 'appeal.submit', 'appeal.list', 'appeal.review',
  'levels', 'levelconfig', 'economy', 'fun', 'lfg', 'selfroles', 'tempvoice',
];

const ADMIN_ONLY = new Set([
  'configure', 'snapshot', 'security', 'raidprotection', 'automod', 'filterword',
  'modules.enable', 'modules.disable', 'server.autorole', 'server.setlogs',
  'server.setwelcome', 'server.setsuggestions', 'server.setbirthdays',
  'server.health', 'levelconfig', 'permissions',
]);
const MODERATOR_ONLY = new Set([
  'moderation', 'appeal.list', 'appeal.review', 'ticket.close',
  'server.lock', 'server.unlock', 'server.slowmode',
  'community.announce', 'community.giveaway',
]);

export function permissionTarget(interaction) {
  const root = interaction.commandName;
  let sub = null;
  try { sub = interaction.options?.getSubcommand(false) ?? null; } catch {}
  return sub ? root + '.' + sub : root;
}

export function normalizePermissionConfig(input = {}) {
  const roles = input.roles && typeof input.roles === 'object' ? input.roles : {};
  const channels = input.channels && typeof input.channels === 'object' ? input.channels : {};
  const clean = source => Object.fromEntries(Object.entries(source).map(([target, rule]) => [
    target,
    {
      allow: [...new Set((Array.isArray(rule?.allow) ? rule.allow : []).filter(x => typeof x === 'string'))],
      deny: [...new Set((Array.isArray(rule?.deny) ? rule.deny : []).filter(x => typeof x === 'string'))],
    },
  ]));
  return { enabled: input.enabled === true, roles: clean(roles), channels: clean(channels), preferredChannelId: typeof input.preferredChannelId === 'string' ? input.preferredChannelId : null, publicResponseChannelIds: Array.isArray(input.publicResponseChannelIds) ? [...new Set(input.publicResponseChannelIds.filter(x => typeof x === 'string'))] : null };
}

function isAdmin(interaction) {
  const permissions = interaction.memberPermissions;
  return interaction.guild?.ownerId === interaction.user.id ||
    permissions?.has(PermissionFlagsBits.Administrator) ||
    permissions?.has(PermissionFlagsBits.ManageGuild);
}

function isModerator(interaction) {
  const p = interaction.memberPermissions;
  return isAdmin(interaction) || [
    PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ModerateMembers,
    PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ManageChannels,
  ].some(flag => p?.has(flag));
}

function matchRule(rules, target, subjectId) {
  const candidates = [...new Set([target, target.split('.')[0], 'all'])];
  for (const key of candidates) {
    const rule = rules[key];
    if (!rule) continue;
    if (rule.deny.includes(subjectId)) return false;
    if (rule.allow.includes(subjectId)) return true;
  }
  return null;
}

function channelDecision(rules, target, channelId) {
  const candidates = [...new Set([target, target.split('.')[0], 'all'])];
  for (const key of candidates) {
    const rule = rules[key];
    if (!rule) continue;
    if (rule.deny.includes(channelId)) return false;
    if (rule.allow.includes(channelId)) return true;
  }
  return null;
}

function isTargetInSet(target, set) {
  return set.has(target) || set.has(target.split('.')[0]);
}

export function checkCommandPermission(interaction, rawConfig) {
  const config = normalizePermissionConfig(rawConfig);
  if (!config.enabled || !interaction.guild || isAdmin(interaction)) return { allowed: true };
  const target = permissionTarget(interaction);
  const member = interaction.member;
  const roles = member?.roles?.cache;
  const roleIds = roles ? [...roles.keys()] : [];
  const staff = isModerator(interaction);

  for (const roleId of roleIds) {
    const decision = matchRule(config.roles, target, roleId);
    if (decision === false) return { allowed: false, reason: 'Your role is not allowed to use this command.' };
    if (decision === true) break;
  }

  const explicitRoleAllow = roleIds.some(id => matchRule(config.roles, target, id) === true);
  if (!explicitRoleAllow) {
    if (isTargetInSet(target, ADMIN_ONLY) && !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return { allowed: false, reason: 'This command is restricted to server administrators.' };
    }
    if (isTargetInSet(target, MODERATOR_ONLY) && !staff) {
      return { allowed: false, reason: 'This command is restricted to moderators and administrators.' };
    }
  }

  if (!staff) {
    const channelId = interaction.channelId;
    const decision = channelDecision(config.channels, target, channelId);
    if (decision === false) return { allowed: false, reason: 'This command is not available in this channel.' };
  }
  return { allowed: true };
}

export function updatePermissionRule(configInput, section, target, action, id) {
  if (!['roles', 'channels'].includes(section)) throw new Error('Invalid permission section.');
  if (!PERMISSION_TARGETS.includes(target)) throw new Error('Unknown command or command group.');
  if (!['allow', 'deny'].includes(action)) throw new Error('Action must be allow or deny.');
  if (typeof id !== 'string' || !id) throw new Error('A role or channel is required.');
  const config = normalizePermissionConfig(configInput);
  config.enabled = true;
  const rule = config[section][target] ??= { allow: [], deny: [] };
  rule.allow = rule.allow.filter(value => value !== id);
  rule.deny = rule.deny.filter(value => value !== id);
  rule[action].push(id);
  return config;
}

export function createDefaultPermissionConfig() {
  return { enabled: true, roles: {}, channels: {}, preferredChannelId: null, publicResponseChannelIds: null };
}

export function updatePublicResponseChannels(configInput, action, channelId) {
  if (!['add', 'remove'].includes(action)) throw new Error('Action must be add or remove.');
  if (typeof channelId !== 'string' || !channelId) throw new Error('A channel is required.');
  const config = normalizePermissionConfig(configInput);

  // A null list means unrestricted. Removing one channel from an unrestricted
  // configuration cannot be represented by an allowlist, so leave it unchanged
  // rather than accidentally turning the empty list into "allow nowhere".
  if (action === 'remove' && config.publicResponseChannelIds === null) {
    return {
      config,
      changed: false,
      message: 'Public responses are currently allowed in every channel. Add the channels you want to allow first; that creates an allowlist.',
    };
  }

  const current = config.publicResponseChannelIds ?? [];
  const next = action === 'add'
    ? [...new Set([...current, channelId])]
    : current.filter(id => id !== channelId);
  return {
    config: { ...config, publicResponseChannelIds: next },
    changed: true,
  };
}

function isEphemeralPayload(payload) {
  return payload?.ephemeral === true || (typeof payload?.flags === 'number' && (payload.flags & 64) === 64);
}

function addPrivateNotice(payload, notice, setEphemeral = true) {
  const next = typeof payload === 'string' ? { content: payload } : (payload && typeof payload === 'object' ? { ...payload } : {});
  next.content = next.content ? notice + '\n\n' + next.content : notice;
  if (setEphemeral) next.ephemeral = true;
  return next;
}

// Public slash-command/component responses are converted to private responses
// outside the configured response channels. Explicitly ephemeral responses pass through.
export function enforcePublicResponseChannels(interaction, rawConfig) {
  if (!interaction.guild || !interaction.channelId) return;
  const config = normalizePermissionConfig(rawConfig);
  if (!Array.isArray(config.publicResponseChannelIds) || config.publicResponseChannelIds.includes(interaction.channelId)) return;

  const channelList = config.publicResponseChannelIds.length
    ? config.publicResponseChannelIds.map(id => '<#' + id + '>').join(', ')
    : 'no channels are currently allowed';
  const notice = '🔒 Public VANTA responses are restricted to ' + channelList + '. This response has been made private. Ephemeral responses still work in any channel.';
  const originalReply = interaction.reply.bind(interaction);
  interaction.reply = payload => isEphemeralPayload(payload)
    ? originalReply(payload)
    : originalReply(addPrivateNotice(payload, notice));

  if (typeof interaction.deferReply === 'function') {
    const originalDeferReply = interaction.deferReply.bind(interaction);
    interaction.deferReply = options => {
      if (isEphemeralPayload(options)) return originalDeferReply(options);
      interaction.__vantaPrivateDeferred = true;
      return originalDeferReply({ ...(options || {}), ephemeral: true });
    };
  }

  if (typeof interaction.editReply === 'function') {
    const originalEditReply = interaction.editReply.bind(interaction);
    interaction.editReply = payload => interaction.__vantaPrivateDeferred
      ? originalEditReply(addPrivateNotice(payload, notice, false))
      : originalEditReply(payload);
  }

  if (typeof interaction.update === 'function') {
    interaction.update = payload => isEphemeralPayload(payload)
      ? originalReply(payload)
      : originalReply(addPrivateNotice(payload, notice));
  }

  if (typeof interaction.deferUpdate === 'function') {
    interaction.deferUpdate = () => {
      interaction.__vantaPrivateDeferred = true;
      return interaction.deferReply({ ephemeral: true });
    };
  }

  if (typeof interaction.followUp === 'function') {
    const originalFollowUp = interaction.followUp.bind(interaction);
    interaction.followUp = payload => isEphemeralPayload(payload)
      ? originalFollowUp(payload)
      : originalFollowUp(addPrivateNotice(payload, notice));
  }
}
