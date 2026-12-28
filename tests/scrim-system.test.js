import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('scrims require team captains and opposing confirmation before completion', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-scrims-'));
  const script = `
    import { loadStore, createTeam, createScrim, acceptScrim, reportScrimResult, confirmScrimResult, getScrim } from './src/lib/store.js';
    await loadStore();
    const a = await createTeam({ guildId:'guild-a', ownerId:'captain-a', name:'Alpha Team', tag:'ALPH', maxMembers:5 });
    const b = await createTeam({ guildId:'guild-a', ownerId:'captain-b', name:'Bravo Team', tag:'BRAV', maxMembers:5 });
    const scrim = await createScrim({ guildId:'guild-a', ownerId:'captain-a', teamId:a.team.id, game:'Rocket League', startsAt:Date.now()+3600000, format:'BO3' });
    const accepted = await acceptScrim('guild-a', scrim.id, b.team.id, 'captain-b');
    const reported = await reportScrimResult('guild-a', scrim.id, 'captain-a', a.team.id);
    const wrongConfirm = await confirmScrimResult('guild-a', scrim.id, 'captain-a');
    const confirmed = await confirmScrimResult('guild-a', scrim.id, 'captain-b');
    const duplicate = await confirmScrimResult('guild-a', scrim.id, 'captain-b');
    process.stdout.write(JSON.stringify({ scrim, accepted, reported, wrongConfirm, confirmed, duplicate, other:getScrim('guild-b',scrim.id) }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.accepted.scrim.status, 'scheduled');
    assert.equal(out.reported.scrim.pendingResult.winnerTeamId, out.scrim.hostTeamId);
    assert.equal(out.wrongConfirm.error, 'not-opponent-captain');
    assert.equal(out.confirmed.scrim.status, 'completed');
    assert.equal(out.confirmed.scrim.winnerTeamId, out.scrim.hostTeamId);
    assert.equal(out.duplicate.error, 'no-pending-result');
    assert.equal(out.other, null);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
