import { PermissionFlagsBits } from 'discord.js';

const ROLE_GROUPS = [
  { id: 'admin', label: 'Leadership' },
  { id: 'moderator', label: 'Moderation' },
  { id: 'support', label: 'Support team' },
  { id: 'member', label: 'Members' },
  { id: 'bot', label: 'Bot roles' },
  { id: 'notification', label: 'Notifications and interests' },
  { id: 'other', label: 'Other roles' },
];

const DEFAULT_ROLE_TEMPLATES = [
  { name: 'Admin', color: 0xE74C3C, aliases: ['admin', 'administrator', 'owner', 'founder'] },
  { name: 'Moderator', color: 0xE67E22, aliases: ['moderator', 'moderators', 'mod', 'mods', 'staff'] },
  { name: 'Support', color: 0x3498DB, aliases: ['support', 'helper', 'helpers'] },
  { name: 'Verified', color: 0x2ECC71, aliases: ['verified'] },
  { name: 'Member', color: 0x95A5A6, aliases: ['member', 'members', 'community'] },
];

function hasPermission(role, permission) {
  try { return role.permissions?.has(permission) === true; } catch { return false; }
}

export function classifyRole(role) {
  const name = String(role?.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (hasPermission(role, PermissionFlagsBits.Administrator) || /(^| )(owner|founder|admin|administrator)( |$)/.test(name)) return 'admin';
  if ([PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages].some(permission => hasPermission(role, permission)) || /(^| )(moderator|moderators|mod|mods)( |$)/.test(name)) return 'moderator';
  if ([PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles].some(permission => hasPermission(role, permission)) || /(^| )(staff|support|helper|helpers)( |$)/.test(name)) return 'support';
  if (/(^| )(member|members|verified|community|gamer|gamers)( |$)/.test(name)) return 'member';
  if (/(^| )(bot|bots)( |$)/.test(name)) return 'bot';
  if (/(notify|notification|announcements|pings|events|interests|games)/.test(name)) return 'notification';
  return 'other';
}

export function getRoleGroupLabel(groupId) {
  return ROLE_GROUPS.find(group => group.id === groupId)?.label || 'Other roles';
}

export function planRoleOrganization(roles, botHighestPosition) {
  return [...roles]
    .filter(role => role && role.id && role.id !== role.guild?.id && !role.managed && role.position < botHighestPosition)
    .sort((a, b) => {
      const groupDifference = ROLE_GROUPS.findIndex(group => group.id === classifyRole(b)) - ROLE_GROUPS.findIndex(group => group.id === classifyRole(a));
      return groupDifference || a.position - b.position || a.name.localeCompare(b.name);
    });
}

export function findMissingDefaultRoles(roles) {
  const names = new Set(roles.map(role => String(role.name || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
  return DEFAULT_ROLE_TEMPLATES.filter(template => !template.aliases.some(alias => names.has(alias))).map(({ name, color }) => ({ name, color }));
}