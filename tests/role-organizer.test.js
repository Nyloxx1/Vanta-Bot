import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyRole, findMissingDefaultRoles, getRoleGroupLabel, planRoleOrganization } from '../src/lib/role-organizer.js';

function role(id, name, position, group = 'other', managed = false) {
  const permissions = new Set(group === 'admin' ? ['Administrator'] : group === 'moderator' ? ['BanMembers'] : group === 'support' ? ['ManageChannels'] : []);
  const flags = { Administrator: 8n, BanMembers: 4n, ManageChannels: 16n };
  return { id, name, position, managed, permissions: { has: permission => [...permissions].some(key => flags[key] === permission) } };
}

test('role classifier recognises permission-based and name-based groups', () => {
  assert.equal(classifyRole(role('1', 'Custom Name', 1, 'admin')), 'admin');
  assert.equal(classifyRole(role('2', 'Mod Team', 2)), 'moderator');
  assert.equal(classifyRole(role('3', 'Support', 3)), 'support');
  assert.equal(classifyRole(role('4', 'Verified', 4)), 'member');
  assert.equal(classifyRole(role('5', 'Game Pings', 5)), 'notification');
  assert.equal(getRoleGroupLabel('admin'), 'Leadership');
});

test('role plan orders lower-priority groups below staff and leadership', () => {
  const roles = [role('member', 'Member', 1), role('admin', 'Admin', 2), role('mod', 'Moderator', 3), role('notify', 'Game Pings', 4)];
  const planned = planRoleOrganization(roles, 10);
  assert.deepEqual(planned.map(item => item.id), ['notify', 'member', 'mod', 'admin']);
});

test('role plan never includes everyone, managed roles or roles at/above bot hierarchy', () => {
  const everyone = { ...role('guild', '@everyone', 0), guild: { id: 'guild' } };
  const roles = [everyone, role('managed', 'Integration', 2, 'other', true), role('high', 'Above Bot', 11), role('low', 'Member', 1)];
  assert.deepEqual(planRoleOrganization(roles, 10).map(item => item.id), ['low']);
});

test('missing starter roles are identified without duplicating common aliases', () => {
  const roles = [{ name: 'Owner' }, { name: 'Mods' }, { name: 'Helpers' }, { name: 'Verified' }, { name: 'Community' }];
  assert.deepEqual(findMissingDefaultRoles(roles), []);
  assert.deepEqual(findMissingDefaultRoles([]).map(item => item.name), ['Admin', 'Moderator', 'Support', 'Verified', 'Member']);
});