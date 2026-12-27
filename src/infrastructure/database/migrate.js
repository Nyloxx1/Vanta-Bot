import { readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export async function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      migration_id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const directory = new URL('./migrations/', import.meta.url);
  const files = (await readdir(directory))
    .filter((file) => /^\d+_[a-z0-9_-]+\.js$/i.test(file))
    .sort();

  const applied = [];
  for (const file of files) {
    const migrationId = file.replace(/\.js$/i, '');
    const exists = db.prepare('SELECT 1 FROM schema_migrations WHERE migration_id = ?').get(migrationId);
    if (exists) continue;

    const migration = await import(new URL(file, directory).href);
    if (typeof migration.up !== 'function') {
      throw new Error(`Database migration ${migrationId} does not export an up(db) function.`);
    }

    const apply = db.transaction(() => {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations (migration_id, applied_at) VALUES (?, ?)')
        .run(migrationId, new Date().toISOString());
    });
    apply();
    applied.push(migrationId);
  }

  return applied;
}
