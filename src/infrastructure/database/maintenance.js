import Database from 'better-sqlite3';
import { copyFile, mkdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

export function inspectDatabaseFile(filename) {
  const path = resolve(filename);
  const db = new Database(path, { readonly: true, fileMustExist: true });
  try {
    const integrity = db.pragma('integrity_check', { simple: true });
    if (integrity !== 'ok') throw new Error('SQLite integrity check failed: ' + integrity);
    const foreignKeyIssues = db.pragma('foreign_key_check');
    if (foreignKeyIssues.length) throw new Error('SQLite foreign-key check found ' + foreignKeyIssues.length + ' issue(s).');
    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name));
    for (const required of ['schema_migrations', 'app_state', 'guild_settings', 'guild_modules']) {
      if (!tables.has(required)) throw new Error('Database is missing required table: ' + required);
    }
    const migrations = db.prepare('SELECT COUNT(*) AS count FROM schema_migrations').get().count;
    if (migrations < 1) throw new Error('Database has no recorded schema migrations.');
    const row = db.prepare('SELECT state_json FROM app_state WHERE id = 1').get();
    if (!row) throw new Error('Database does not contain the VANTA application state record.');
    let state;
    try { state = JSON.parse(row.state_json); } catch { throw new Error('The VANTA application state record is not valid JSON.'); }
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('The VANTA application state must be a JSON object.');
    return { ok: true, integrity, migrationCount: migrations, stateSectionCount: Object.keys(state).length, path };
  } finally { db.close(); }
}

export async function restoreDatabaseFile({ source, target, backupDirectory }) {
  if (!source || !target) throw new Error('A source backup and target database path are required.');
  const sourcePath = resolve(source), targetPath = resolve(target);
  if (sourcePath === targetPath) throw new Error('The source backup and target database must be different files.');
  inspectDatabaseFile(sourcePath);
  await mkdir(dirname(targetPath), { recursive: true });
  const backupDir = resolve(backupDirectory || './data/backups');
  await mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(':', '-');
  const safetyBackup = resolve(backupDir, 'vanta-pre-restore-' + stamp + '.sqlite');
  const temporary = targetPath + '.restore-' + stamp;
  let hadTarget = false;
  try { await stat(targetPath); hadTarget = true; }
  catch (error) { if (error?.code !== 'ENOENT') throw error; }

  if (hadTarget) {
    const current = new Database(targetPath);
    try { await current.backup(safetyBackup); } finally { current.close(); }
    inspectDatabaseFile(safetyBackup);
  }

  try {
    await copyFile(sourcePath, temporary);
    inspectDatabaseFile(temporary);
    await rm(targetPath, { force: true });
    await rm(targetPath + '-wal', { force: true });
    await rm(targetPath + '-shm', { force: true });
    await rename(temporary, targetPath);
    const restored = inspectDatabaseFile(targetPath);
    return { ...restored, safetyBackup: hadTarget ? safetyBackup : null };
  } catch (error) {
    if (hadTarget) await copyFile(safetyBackup, targetPath).catch(() => null);
    throw error;
  } finally { await rm(temporary, { force: true }).catch(() => null); }
}
