import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits } from 'discord.js';
import { checkCommandPermission, createDefaultPermissionConfig, updatePermissionRule } from '../src/lib/command-permissions.js';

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
