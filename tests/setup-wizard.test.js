import test from 'node:test';
import assert from 'node:assert/strict';
import { getSetupWizardItems } from '../src/lib/setup-wizard.js';

test('setup wizard lists the supported server and community destinations', () => {
  const items = getSetupWizardItems({});
  assert.ok(items.length >= 10);
  assert.ok(items.some(item => item.key === 'applicationReviewChannelId'));
  assert.ok(items.some(item => item.key === 'confessionChannelId'));
  assert.ok(items.every(item => typeof item.configured === 'boolean'));
});

test('setup wizard reports configured values without mutating settings', () => {
  const settings = { welcomeChannelId: '12345678901234567', communityStaffRoleId: '23456789012345678' };
  const before = structuredClone(settings);
  const items = getSetupWizardItems(settings);
  assert.equal(items.find(item => item.key === 'welcomeChannelId').configured, true);
  assert.equal(items.find(item => item.key === 'communityStaffRoleId').configured, true);
  assert.equal(items.find(item => item.key === 'logChannelId').configured, false);
  assert.deepEqual(settings, before);
});
