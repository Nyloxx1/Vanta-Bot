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

function serializeCurrentOverwrites(channel) {
  return [...channel.permissionOverwrites.cache.values()].map(serializeOverwrite)
    .sort((a, b) => a.id.localeCompare(b.id));
}

function compareFields(saved, current, fields) {
  return fields.filter(([key]) => saved[key] !== current[key]).map(([key, label]) => label);
}

export function buildSnapshotRestorePreview(guild, snapshot) {
  summarizeSnapshot(snapshot);
  if (!guild?.id || snapshot.guildId !== guild.id) {
    throw new Error('This snapshot belongs to a different server and cannot be previewed here.');
  }
  const currentRoles = guild.roles?.cache;
  const currentChannels = guild.channels?.cache;
  if (!currentRoles || !currentChannels) throw new Error('Fetch the current server roles and channels before previewing a snapshot.');

  const missingRoles = [];
  const changedRoles = [];
  for (const saved of snapshot.roles) {
    const current = currentRoles.get(saved.id);
    if (!current) {
      missingRoles.push({ id: saved.id, name: saved.name });
      continue;
    }
    const changes = compareFields(saved, {
      name: current.name,
      color: current.color,
      hoist: current.hoist,
      mentionable: current.mentionable,
      permissions: current.permissions.bitfield.toString(),
      position: current.position,
    }, [
      ['name', 'name'], ['color', 'colour'], ['hoist', 'display separately'],
      ['mentionable', 'mentionable setting'], ['permissions', 'permissions'], ['position', 'role position'],
    ]);
    if (changes.length) changedRoles.push({ id: saved.id, name: saved.name, changes });
  }

  const missingChannels = [];
  const changedChannels = [];
  for (const saved of snapshot.channels) {
    const current = currentChannels.get(saved.id);
    if (!current) {
      missingChannels.push({ id: saved.id, name: saved.name, type: saved.type });
      continue;
    }
    const currentValues = {
      name: current.name,
      type: current.type,
      parentId: current.parentId ?? null,
      position: current.rawPosition ?? 0,
      topic: 'topic' in current ? current.topic : null,
      nsfw: 'nsfw' in current ? current.nsfw : false,
      rateLimitPerUser: 'rateLimitPerUser' in current ? current.rateLimitPerUser : 0,
      bitrate: 'bitrate' in current ? current.bitrate : null,
      userLimit: 'userLimit' in current ? current.userLimit : null,
    };
    const changes = compareFields(saved, currentValues, [
      ['name', 'name'], ['type', 'channel type'], ['parentId', 'category'],
      ['position', 'position'], ['topic', 'topic'], ['nsfw', 'NSFW setting'],
      ['rateLimitPerUser', 'slowmode'], ['bitrate', 'bitrate'], ['userLimit', 'user limit'],
    ]);
    const savedOverwrites = [...(saved.permissionOverwrites ?? [])].sort((a, b) => a.id.localeCompare(b.id));
    if (JSON.stringify(savedOverwrites) !== JSON.stringify(serializeCurrentOverwrites(current))) changes.push('permission overwrites');
    if (changes.length) changedChannels.push({ id: saved.id, name: saved.name, changes });
  }

  const savedRoleIds = new Set(snapshot.roles.map(role => role.id));
  const savedChannelIds = new Set(snapshot.channels.map(channel => channel.id));
  const extraRoles = [...currentRoles.values()].filter(role => role.id !== guild.id && !role.managed && !savedRoleIds.has(role.id)).map(role => ({ id: role.id, name: role.name }));
  const extraChannels = [...currentChannels.values()].filter(channel => SNAPSHOT_CHANNEL_TYPES.has(channel.type) && !savedChannelIds.has(channel.id)).map(channel => ({ id: channel.id, name: channel.name, type: channel.type }));

  return {
    snapshotName: snapshot.name,
    missingRoles,
    changedRoles,
    missingChannels,
    changedChannels,
    extraRoles,
    extraChannels,
    summary: {
      missingRoles: missingRoles.length,
      changedRoles: changedRoles.length,
      missingChannels: missingChannels.length,
      changedChannels: changedChannels.length,
      preservedExtraRoles: extraRoles.length,
      preservedExtraChannels: extraChannels.length,
    },
    destructiveChanges: 0,
  };
}
