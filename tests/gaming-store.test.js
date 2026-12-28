import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('teams and tournament state persist with guild isolation and opponent-confirmed progression', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-gaming-'));
  const script = `
    import assert from 'node:assert/strict';
    import { loadStore, createTeam, joinTeam, getTeam, getMemberTeam, createTournament, joinTournament, getTournament, reportTournamentResult, confirmTournamentResult } from './src/lib/store.js';
    await loadStore();

    const created = await createTeam({ guildId: 'guild-a', ownerId: 'user-1', name: 'Alpha Squad', tag: 'ALP', maxMembers: 4 });
    assert.ok(created.team.id.startsWith('TEAM-'));
    assert.equal((await joinTeam('guild-a', created.team.id, 'user-2')).team.members.length, 2);
    assert.equal((await joinTeam('guild-b', created.team.id, 'user-3')).error, 'not-found');
    assert.equal(getMemberTeam('guild-b', 'user-2'), null);
    assert.equal((await joinTeam('guild-a', created.team.id, 'user-1')).error, 'already-in-team');
    assert.equal(getTeam('guild-a', created.team.id).members.length, 2);

    const cup = await createTournament({ guildId: 'guild-a', ownerId: 'user-1', name: 'VANTA Cup', game: 'Rocket League', size: 4 });
    for (const user of ['user-1', 'user-2', 'user-3', 'user-4']) {
      const result = await joinTournament('guild-a', cup.id, user);
      assert.equal(result.error, undefined);
    }
    assert.equal(getTournament('guild-a', cup.id).status, 'in_progress');
    assert.equal(getTournament('guild-b', cup.id), null);
    assert.equal((await reportTournamentResult('guild-a', cup.id, 'R1-M1', 'outsider', 'user-1')).error, 'invalid-match');

    await reportTournamentResult('guild-a', cup.id, 'R1-M1', 'user-1', 'user-1');
    assert.equal((await confirmTournamentResult('guild-a', cup.id, 'R1-M1', 'user-1')).error, 'not-opponent');
    await confirmTournamentResult('guild-a', cup.id, 'R1-M1', 'user-2');
    await reportTournamentResult('guild-a', cup.id, 'R1-M2', 'user-3', 'user-4');
    await confirmTournamentResult('guild-a', cup.id, 'R1-M2', 'user-4');
    assert.deepEqual([getTournament('guild-a', cup.id).matches.find(match => match.id === 'R2-M1').player1, getTournament('guild-a', cup.id).matches.find(match => match.id === 'R2-M1').player2], ['user-1', 'user-4']);
    await reportTournamentResult('guild-a', cup.id, 'R2-M1', 'user-1', 'user-1');
    const final = await confirmTournamentResult('guild-a', cup.id, 'R2-M1', 'user-4');
    assert.equal(final.tournament.status, 'completed');
    assert.equal(final.tournament.winnerId, 'user-1');
  `;
  try {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, DATABASE_PATH: join(directory, 'gaming.sqlite') },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
