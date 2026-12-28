import { mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { getDatabase, closeDatabase } from '../src/infrastructure/database/connection.js';
import { inspectDatabaseFile } from '../src/infrastructure/database/maintenance.js';
const source = resolve(process.env.DATABASE_PATH || './data/vanta.sqlite');
const backupDirectory = resolve(process.env.DATABASE_BACKUP_DIR || './data/backups');
const stamp = new Date().toISOString().replaceAll(':', '-');
const destination = resolve(backupDirectory, `vanta-${stamp}.sqlite`);
try {
  await stat(source);
  await mkdir(dirname(destination), { recursive: true });
  await getDatabase().backup(destination);
  const verification = inspectDatabaseFile(destination);
  console.log('Verified VANTA SQLite backup created:', verification.path);
} finally { closeDatabase(); }
