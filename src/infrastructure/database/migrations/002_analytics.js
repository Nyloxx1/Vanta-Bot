export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guild_activity_daily (
      guild_id TEXT NOT NULL,
      day_utc TEXT NOT NULL,
      messages INTEGER NOT NULL DEFAULT 0 CHECK (messages >= 0),
      joins INTEGER NOT NULL DEFAULT 0 CHECK (joins >= 0),
      PRIMARY KEY (guild_id, day_utc)
    );
    CREATE INDEX IF NOT EXISTS idx_guild_activity_day ON guild_activity_daily(day_utc);
    CREATE TABLE IF NOT EXISTS guild_analytics_settings (
      guild_id TEXT PRIMARY KEY,
      retention_days INTEGER NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 7 AND 90),
      updated_at TEXT NOT NULL
    );
  `);
}
