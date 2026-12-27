import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

let database;

export function getDatabase() {
  if (database) return database;

  const filename = resolve(process.env.DATABASE_PATH || './data/vanta.sqlite');
  mkdirSync(dirname(filename), { recursive: true });

  database = new Database(filename);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  database.pragma('busy_timeout = 5000');
  database.pragma('synchronous = NORMAL');

  return database;
}

export function closeDatabase() {
  if (!database) return;
  database.close();
  database = undefined;
}
