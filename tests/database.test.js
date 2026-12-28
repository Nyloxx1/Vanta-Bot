import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { runMigrations } from '../src/infrastructure/database/migrate.js';

test('SQLite migrations create the initial schema and are repeatable', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-db-'));
  const db = new Database(join(directory, 'test.sqlite'));

  try {
    const firstRun = await runMigrations(db);
    const secondRun = await runMigrations(db);

    assert.deepEqual(firstRun, ['001_initial', '002_analytics']);
    assert.deepEqual(secondRun, []);
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_settings'").get().name, 'guild_settings');
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_modules'").get().name, 'guild_modules');
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_activity_daily'").get().name, 'guild_activity_daily');
    assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'guild_analytics_settings'").get().name, 'guild_analytics_settings');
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

test('legacy JSON is imported once and the original file is preserved', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-import-'));
  const databasePath = join(directory, 'vanta.sqlite');
  const legacyPath = join(directory, 'store.json');
  const original = {
    warnings: { 'guild-1:user-1': [{ reason: 'fixture' }] },
    cases: [{ guildId: 'guild-1', userId: 'user-1', type: 'WARN' }],
    settings: { 'guild-1': { welcomeChannelId: 'channel-1' } },
    economy: { 'guild-1:user-1': { coins: 250, inventory: {}, lastDaily: 0, lastWork: 0, pet: null } },
    xp: { 'guild-1:user-1': { xp: 900, level: 3 } },
    reminders: [], giveaways: [], birthdays: {}, birthdayAnnouncements: {},
  };
  const originalText = JSON.stringify(original);
  writeFileSync(legacyPath, originalText);

  const script = fileURLToPath(new URL('../scripts/migrate-json-to-sqlite.js', import.meta.url));
  const env = { ...process.env, DATABASE_PATH: databasePath, LEGACY_STORE_PATH: legacyPath };
  try {
    const first = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    assert.equal(first.status, 0, first.stderr || first.stdout);
    assert.match(first.stdout, /Imported the existing JSON store into SQLite/);
    assert.equal(readFileSync(legacyPath, 'utf8'), originalText);

    const db = new Database(databasePath, { readonly: true });
    const imported = JSON.parse(db.prepare('SELECT state_json FROM app_state WHERE id = 1').get().state_json);
    db.close();
    assert.equal(imported.economy['guild-1:user-1'].coins, 250);
    assert.equal(imported.settings['guild-1'].welcomeChannelId, 'channel-1');

    const second = spawnSync(process.execPath, [script], { env, encoding: 'utf8' });
    assert.equal(second.status, 0, second.stderr || second.stdout);
    assert.match(second.stdout, /SQLite already contains VANTA data/);
    assert.equal(readFileSync(legacyPath, 'utf8'), originalText);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
