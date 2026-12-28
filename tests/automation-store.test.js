import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('automation store persists role assignment targets and rejects unsafe triggers', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-automation-role-'));
  const script = `
    import { loadStore, createAutomationWorkflow, getAutomationWorkflow } from './src/lib/store.js';
    await loadStore();
    const role = await createAutomationWorkflow({ guildId:'guild-a', ownerId:'owner-a', triggerType:'member_join', actionType:'assign_role', roleId:'123456789012345678' });
    let rejected = null;
    try {
      await createAutomationWorkflow({ guildId:'guild-a', ownerId:'owner-a', triggerType:'keyword', actionType:'assign_role', roleId:'123456789012345678' });
    } catch (error) { rejected = error.message; }
    process.stdout.write(JSON.stringify({ role, saved:getAutomationWorkflow('guild-a',role.id), rejected }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.role.actionType, 'assign_role');
    assert.equal(out.role.roleId, '123456789012345678');
    assert.equal(out.role.enabled, false);
    assert.equal(out.saved.roleId, '123456789012345678');
    assert.match(out.rejected, /member-join/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
