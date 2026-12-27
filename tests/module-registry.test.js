import test from 'node:test';
import assert from 'node:assert/strict';
import { listModules, getModule, getModuleForCommand, isAlwaysEnabled } from '../src/core/module-registry/registry.js';

test('module manifests have unique IDs and command ownership', () => {
  const modules = listModules();
  assert.equal(new Set(modules.map(module => module.id)).size, modules.length);
  const commands = modules.flatMap(module => module.commands);
  assert.equal(new Set(commands).size, commands.length);
});

test('known commands resolve to their module and unknown commands stay in core', () => {
  assert.equal(getModuleForCommand('ban'), 'moderation');
  assert.equal(getModuleForCommand('automod'), 'security');
  assert.equal(getModuleForCommand('daily'), 'economy');
  assert.equal(getModuleForCommand('modules'), 'core');
  assert.equal(getModuleForCommand('unknown-command'), 'core');
});

test('core module cannot be disabled', () => {
  assert.equal(isAlwaysEnabled('core'), true);
  assert.equal(isAlwaysEnabled('moderation'), false);
  assert.equal(getModule('not-a-module'), null);
});
