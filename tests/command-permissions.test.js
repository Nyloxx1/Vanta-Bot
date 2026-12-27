import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { checkCommandPermission, createDefaultPermissionConfig, updatePermissionRule, updatePublicResponseChannels, enforcePublicResponseChannels } from '../src/lib/command-permissions.js';

function interaction({ commandName = 'fun', subcommand = null, roles = [], channelId = 'general', permissions = [], ownerId = 'owner', userId = 'member' } = {}) {
  const bits = new Set(permissions);
  return {
    commandName,
    options: { getSubcommand: () => subcommand },
    guild: { ownerId },
    guildId: 'guild',
    channelId,
    user: { id: userId },
    member: { roles: { cache: new Map(roles.map(id => [id, { id }])) } },
    memberPermissions: { has: flag => bits.has(flag) },
  };
}

test('permission manager is inert until setup is enabled', () => {
  assert.equal(checkCommandPermission(interaction(), createDefaultPermissionConfig()).allowed, true);
});

test('members can use public commands after setup', () => {
  const config = { ...createDefaultPermissionConfig(), enabled: true };
  assert.equal(checkCommandPermission(interaction(), config).allowed, true);
});

test('moderation commands are restricted to staff by default', () => {
  const config = { ...createDefaultPermissionConfig(), enabled: true };
  assert.equal(checkCommandPermission(interaction({ commandName: 'moderation', subcommand: 'ban' }), config).allowed, false);
  assert.equal(checkCommandPermission(interaction({ commandName: 'moderation', subcommand: 'ban', permissions: [PermissionFlagsBits.BanMembers] }), config).allowed, true);
});

test('server owner always bypasses VANTA permission rules', () => {
  const config = { ...createDefaultPermissionConfig(), enabled: true };
  config.channels.all = { allow: [], deny: ['general'] };
  assert.equal(checkCommandPermission(interaction({ userId: 'owner' }), config).allowed, true);
});

test('channel deny blocks public commands for members', () => {
  let config = { ...createDefaultPermissionConfig(), enabled: true };
  config = updatePermissionRule(config, 'channels', 'all', 'deny', 'general');
  assert.equal(checkCommandPermission(interaction({ channelId: 'general' }), config).allowed, false);
  assert.equal(checkCommandPermission(interaction({ channelId: 'bot-commands' }), config).allowed, true);
});

test('specific command allow overrides a broad channel deny', () => {
  let config = { ...createDefaultPermissionConfig(), enabled: true };
  config = updatePermissionRule(config, 'channels', 'all', 'deny', 'general');
  config = updatePermissionRule(config, 'channels', 'fun', 'allow', 'general');
  assert.equal(checkCommandPermission(interaction({ commandName: 'fun', subcommand: 'coinflip' }), config).allowed, true);
  assert.equal(checkCommandPermission(interaction({ commandName: 'economy', subcommand: 'daily' }), config).allowed, false);
});

test('specific channel allow is an exception and does not create an allowlist', () => {
  let config = { ...createDefaultPermissionConfig(), enabled: true };
  config = updatePermissionRule(config, 'channels', 'economy', 'allow', 'bot-commands');
  assert.equal(checkCommandPermission(interaction({ commandName: 'economy', subcommand: 'daily', channelId: 'bot-commands' }), config).allowed, true);
  assert.equal(checkCommandPermission(interaction({ commandName: 'economy', subcommand: 'daily', channelId: 'general' }), config).allowed, true);
});

test('role deny blocks a member and role allow can grant a custom command group', () => {
  let config = { ...createDefaultPermissionConfig(), enabled: true };
  config = updatePermissionRule(config, 'roles', 'fun', 'deny', 'muted');
  assert.equal(checkCommandPermission(interaction({ roles: ['muted'] }), config).allowed, false);
  config = updatePermissionRule(config, 'roles', 'fun', 'allow', 'vip');
  assert.equal(checkCommandPermission(interaction({ roles: ['vip'] }), config).allowed, true);
});

test('moderators bypass channel restrictions but not administrator-only commands', () => {
  let config = { ...createDefaultPermissionConfig(), enabled: true };
  config = updatePermissionRule(config, 'channels', 'all', 'deny', 'general');
  const moderator = interaction({ commandName: 'fun', permissions: [PermissionFlagsBits.ManageMessages] });
  assert.equal(checkCommandPermission(moderator, config).allowed, true);
  const adminOnly = interaction({ commandName: 'configure', permissions: [PermissionFlagsBits.ManageMessages] });
  assert.equal(checkCommandPermission(adminOnly, config).allowed, false);
});


test('removing a channel from unrestricted mode does not lock out every channel', () => {
  const original = createDefaultPermissionConfig();
  const result = updatePublicResponseChannels(original, 'remove', 'general');
  assert.equal(result.changed, false);
  assert.equal(result.config.publicResponseChannelIds, null);
  assert.match(result.message, /allowed in every channel/);
});

test('adding a channel creates an allowlist and removing it updates the allowlist', () => {
  const added = updatePublicResponseChannels(createDefaultPermissionConfig(), 'add', 'bot-commands');
  assert.equal(added.changed, true);
  assert.deepEqual(added.config.publicResponseChannelIds, ['bot-commands']);
  const removed = updatePublicResponseChannels(added.config, 'remove', 'bot-commands');
  assert.deepEqual(removed.config.publicResponseChannelIds, []);
});

function responseInteraction(channelId = 'general') {
  const calls = [];
  return {
    guild: { id: 'guild' },
    channelId,
    calls,
    reply: async payload => { calls.push(['reply', payload]); },
    deferReply: async options => { calls.push(['deferReply', options]); },
    editReply: async payload => { calls.push(['editReply', payload]); },
    followUp: async payload => { calls.push(['followUp', payload]); },
    update: async payload => { calls.push(['update', payload]); },
    deferUpdate: async () => { calls.push(['deferUpdate']); },
  };
}

test('public responses outside allowed channels are converted to ephemeral replies', async () => {
  const i = responseInteraction('general');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  await i.reply({ content: 'Public result' });
  assert.equal(i.calls[0][1].ephemeral, true);
  assert.match(i.calls[0][1].content, /made private/);
  assert.match(i.calls[0][1].content, /Public result/);
});

test('explicitly ephemeral responses are unchanged in any channel', async () => {
  const i = responseInteraction('general');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  const payload = { content: 'Private result', ephemeral: true };
  await i.reply(payload);
  assert.equal(i.calls[0][1], payload);
});

test('public deferred responses become ephemeral and retain the result', async () => {
  const i = responseInteraction('general');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  await i.deferReply({ fetchReply: true });
  await i.editReply({ content: 'Deferred result' });
  assert.equal(i.calls[0][1].ephemeral, true);
  assert.match(i.calls[1][1].content, /made private/);
  assert.match(i.calls[1][1].content, /Deferred result/);
});

test('public responses remain public in an allowed channel', async () => {
  const i = responseInteraction('bot-commands');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  const payload = { content: 'Public result' };
  await i.reply(payload);
  assert.equal(i.calls[0][1], payload);
});

test('component update outside allowed channels becomes an ephemeral reply', async () => {
  const i = responseInteraction('general');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  await i.update({ content: 'Updated component message' });
  assert.equal(i.calls[0][0], 'reply');
  assert.equal(i.calls[0][1].ephemeral, true);
  assert.match(i.calls[0][1].content, /made private/);
  assert.match(i.calls[0][1].content, /Updated component message/);
});

test('deferred component updates become private deferred replies', async () => {
  const i = responseInteraction('general');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  await i.deferUpdate();
  await i.editReply({ content: 'Private component result' });
  assert.equal(i.calls[0][0], 'deferReply');
  assert.equal(i.calls[0][1].ephemeral, true);
  assert.equal(i.calls[1][0], 'editReply');
  assert.match(i.calls[1][1].content, /made private/);
  assert.match(i.calls[1][1].content, /Private component result/);
});

test('component updates remain unchanged in allowed channels', async () => {
  const i = responseInteraction('bot-commands');
  enforcePublicResponseChannels(i, { ...createDefaultPermissionConfig(), publicResponseChannelIds: ['bot-commands'] });
  const payload = { content: 'Allowed component update' };
  await i.update(payload);
  assert.equal(i.calls[0][0], 'update');
  assert.equal(i.calls[0][1], payload);
});
