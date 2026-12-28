import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runMigrations } from '../src/infrastructure/database/migrate.js';
import { inspectDatabaseFile, restoreDatabaseFile } from '../src/infrastructure/database/maintenance.js';

async function createDatabase(filename, payload) {
  const db = new Database(filename);
  try {
    await runMigrations(db);
    db.prepare('INSERT INTO app_state (id, state_json, updated_at) VALUES (1, ?, ?)').run(JSON.stringify(payload), new Date().toISOString());
  } finally { db.close(); }
}

test('database verification checks schema, migrations, state and integrity', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-verify-'));
  const filename = join(directory, 'source.sqlite');
  try {
    await createDatabase(filename, { settings: {}, economy: {} });
    const result = inspectDatabaseFile(filename);
    assert.equal(result.ok, true);
    assert.equal(result.integrity, 'ok');
    assert.ok(result.migrationCount >= 1);
    assert.equal(result.stateSectionCount, 2);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('database restore verifies source, backs up target and restores validated state', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-restore-'));
  const source = join(directory, 'source.sqlite'), target = join(directory, 'target.sqlite'), backups = join(directory, 'backups');
  try {
    await createDatabase(source, { marker: 'source-state' });
    await createDatabase(target, { marker: 'old-target-state' });
    const result = await restoreDatabaseFile({ source, target, backupDirectory: backups });
    assert.equal(result.ok, true);
    assert.equal(existsSync(result.safetyBackup), true);
    const db = new Database(target, { readonly: true });
    const state = JSON.parse(db.prepare('SELECT state_json FROM app_state WHERE id = 1').get().state_json);
    db.close();
    assert.equal(state.marker, 'source-state');
    const oldBackup = new Database(result.safetyBackup, { readonly: true });
    const oldState = JSON.parse(oldBackup.prepare('SELECT state_json FROM app_state WHERE id = 1').get().state_json);
    oldBackup.close();
    assert.equal(oldState.marker, 'old-target-state');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('restore refuses corrupt or unrecognised source files without changing the target', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-invalid-'));
  const source = join(directory, 'invalid.sqlite'), target = join(directory, 'target.sqlite');
  try {
    await createDatabase(target, { marker: 'keep-me' });
    const bad = new Database(source); bad.exec('CREATE TABLE unrelated (id INTEGER PRIMARY KEY)'); bad.close();
    await assert.rejects(() => restoreDatabaseFile({ source, target, backupDirectory: join(directory, 'backups') }), /missing required table/);
    const db = new Database(target, { readonly: true });
    const state = JSON.parse(db.prepare('SELECT state_json FROM app_state WHERE id = 1').get().state_json);
    db.close();
    assert.equal(state.marker, 'keep-me');
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
