import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { getDatabase, closeDatabase } from '../src/infrastructure/database/connection.js';

const source = resolve(process.env.DATABASE_PATH || './data/vanta.sqlite');
const backupDirectory = resolve(process.env.DATABASE_BACKUP_DIR || './data/backups');
const stamp = new Date().toISOString().replaceAll(':', '-');
const destination = resolve(backupDirectory, `vanta-${stamp}.sqlite`);

try {
  await mkdir(dirname(destination), { recursive: true });
  const db = getDatabase();
  await db.backup(destination);

  const verification = new Database(destination, { readonly: true, fileMustExist: true });
  const result = verification.pragma('integrity_check', { simple: true });
  verification.close();

  if (result !== 'ok') throw new Error(`Backup integrity check failed: ${result}`);
  console.log(`Verified SQLite backup created at ${destination}`);
} finally {
  closeDatabase();
}
