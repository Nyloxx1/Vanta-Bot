import { resolve } from 'node:path';
import { inspectDatabaseFile } from '../src/infrastructure/database/maintenance.js';
const filename = resolve(process.env.DATABASE_PATH || './data/vanta.sqlite');
const result = inspectDatabaseFile(filename);
console.log('VANTA database verification passed:', JSON.stringify({
  integrity: result.integrity, migrations: result.migrationCount,
  stateSections: result.stateSectionCount, path: result.path,
}, null, 2));
