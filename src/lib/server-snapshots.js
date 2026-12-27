const SNAPSHOT_CHANNEL_TYPES = new Set([0, 2, 4, 5, 13, 15, 16]);
const MAX_NAME_LENGTH = 32;

export function validateSnapshotName(value) {
  if (typeof value !== 'string') return false;
  return /^[a-z0-9][a-z0-9-_]{1,31}$/i.test(value.trim()) && value.trim().length <= MAX_NAME_LENGTH;
}

function serializeOverwrite(overwrite) {
  return {
    id: overwrite.id,
    type: overwrite.type,
    allow: overwrite.allow.bitfield.toString(),
    deny: overwrite.deny.bitfield.toString(),
  };
}

export function createServerSnapshot(guild, name, createdBy, now = Date.now()) {
  if (!guild || !guild.roles?.cache || !guild.channels?.cache) throw new Error('A cached Discord server is required.');
  if (!validateSnapshotName(name)) throw new Error('Snapshot names must be 2–32 characters and use letters, numbers, hyphens or underscores.');
  const roles = [...guild.roles.cache.values()]
    .filter(role => !role.managed && role.id !== guild.id)
    .map(role => ({
      id: role.id,
      name: role.name,
      color: role.color,
      hoist: role.hoist,
      mentionable: role.mentionable,
      permissions: role.permissions.bitfield.toString(),
      position: role.position,
    }));
  const channels = [...guild.channels.cache.values()]
    .filter(channel => SNAPSHOT_CHANNEL_TYPES.has(channel.type))
    .map(channel => ({
      id: channel.id,
      name: channel.name,
      type: channel.type,
      parentId: channel.parentId ?? null,
      position: channel.rawPosition ?? 0,
      topic: 'topic' in channel ? channel.topic : null,
      nsfw: 'nsfw' in channel ? channel.nsfw : false,
      rateLimitPerUser: 'rateLimitPerUser' in channel ? channel.rateLimitPerUser : 0,
      bitrate: 'bitrate' in channel ? channel.bitrate : null,
      userLimit: 'userLimit' in channel ? channel.userLimit : null,
      permissionOverwrites: [...channel.permissionOverwrites.cache.values()].map(serializeOverwrite),
    }));
  return {
    name: name.trim(),
    guildId: guild.id,
    guildName: guild.name,
    createdAt: now,
    createdBy,
    roles,
    channels,
    counts: {
      roles: roles.length,
      channels: channels.length,
      categories: channels.filter(channel => channel.type === 4).length,
    },
    formatVersion: 1,
  };
}

export function summarizeSnapshot(snapshot) {
  if (!snapshot || snapshot.formatVersion !== 1 || !Array.isArray(snapshot.roles) || !Array.isArray(snapshot.channels)) {
    throw new Error('This snapshot is invalid or uses an unsupported format.');
  }
  return {
    name: snapshot.name,
    createdAt: snapshot.createdAt,
    createdBy: snapshot.createdBy,
    guildName: snapshot.guildName,
    ...snapshot.counts,
  };
}
