import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/infrastructure/database/migrate.js';

test('SQLite migrations create the initial schema and are repeatable', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-'));
  const db = new Database(join(directory, 'test.sqlite'));

  try {
    const firstRun = await runMigrations(db);
    const secondRun = await runMigrations(db);

    assert.deepEqual(firstRun, ['001_initial']);
    assert.deepEqual(secondRun, []);
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_settings'").get().name, 'guild_settings');
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_modules'").get().name, 'guild_modules');
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('guild module configuration is isolated by guild and module', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-'));
  const db = new Database(join(directory, 'test.sqlite'));

  try {
    await runMigrations(db);
    const insert = db.prepare('INSERT INTO guild_modules (guild_id, module_id, enabled, config_json, updated_at) VALUES (?, ?, ?, ?, ?)');
    insert.run('guild-a', 'moderation', 1, '{"mode":"strict"}', new Date().toISOString());
    insert.run('guild-b', 'moderation', 0, '{}', new Date().toISOString());

    assert.equal(db.prepare('SELECT enabled FROM guild_modules WHERE guild_id = ? AND module_id = ?').get('guild-a', 'moderation').enabled, 1);
    assert.equal(db.prepare('SELECT enabled FROM guild_modules WHERE guild_id = ? AND module_id = ?').get('guild-b', 'moderation').enabled, 0);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
