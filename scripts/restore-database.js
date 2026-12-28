import { resolve } from 'node:path';
import { restoreDatabaseFile } from '../src/infrastructure/database/maintenance.js';
const source = process.argv[2];
if (!source) {
  console.error('Usage: npm run db:restore -- path/to/verified-backup.sqlite');
  process.exit(2);
}
const result = await restoreDatabaseFile({
  source: resolve(source),
  target: resolve(process.env.DATABASE_PATH || './data/vanta.sqlite'),
  backupDirectory: resolve(process.env.DATABASE_BACKUP_DIR || './data/backups'),
});
console.log('VANTA database restored and verified:', result.path);
if (result.safetyBackup) console.log('Pre-restore safety backup:', result.safetyBackup);
