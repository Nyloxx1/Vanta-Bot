# VANTA database and Wispbyte setup

VANTA now uses a local SQLite database. No Cloudflare account or separately created database is required.

## Runtime requirements

- Node.js 22 or newer (Node.js 26 is supported by the current SQLite dependency).
- Install dependencies with `npm install`.
- Keep the SQLite database on persistent storage.
- Keep the bot to one running process while using this SQLite adapter.

## Native SQLite dependency compatibility

VANTA uses `better-sqlite3` 13.x. This release line uses Node-API and includes platform binaries, avoiding the old Node-version-specific `node-v147` binding lookup that affected the previous 11.x dependency on Node.js 26.

If the host retains dependencies across deployments, perform one clean dependency install after upgrading: stop the bot, remove the existing `node_modules` directory, run `npm install`, then start the bot. Do not copy `node_modules` from a Windows development machine to the Linux host.

## Environment variables

```env
DATABASE_PATH=./data/vanta.sqlite
DATABASE_BACKUP_DIR=./data/backups
```

Both values are optional. These defaults place the database and backups under the repository's `data/` directory, which is excluded from Git.

## First startup / JSON import

1. Stop the running bot before changing its files.
2. Make a separate copy of `data/store.json` if it exists.
3. Update the bot files, remove the old `node_modules` directory on the host if it is retained between deployments, then run `npm install`.
4. Run `npm run db:migrate` once.
5. Check the migration report and confirm the source counts.
6. Start the bot with `npm start`.

On the first database initialization, VANTA imports the existing `data/store.json` state if present. The original JSON file is not deleted or modified. If the database already contains state, VANTA does not import the JSON file again.

If the importer reports invalid JSON or a database error, stop and investigate; do not delete either file. Restore from a known-good copy if necessary.

## Backups

Run `npm run db:backup` to create a timestamped SQLite backup under `data/backups/`. The script uses SQLite's backup API and runs an integrity check against the resulting copy.

Backups stored on the same host are not sufficient protection against host or account loss. Periodically download a copy to a separate trusted location. Never commit database files or backups to Git.

## Wispbyte persistence check — required before production cutover

The code cannot determine whether a Wispbyte server's filesystem survives reinstallations, rebuilds, or moving between server instances. Before relying on SQLite in production:

1. Confirm the server has a persistent disk or persistent application directory.
2. Confirm the configured `DATABASE_PATH` points inside that persistent location.
3. Run the bot, create a test setting, restart the process, and confirm the setting remains.
4. If a reinstall/rebuild is planned, make and download a verified backup first.

Do not deploy the SQLite version to the live bot until persistence is confirmed. SQLite is a single-process database; do not run multiple bot instances against the same database file.

## Current migration boundary

This release preserves the existing store API and moves its durable state into SQLite so current commands can continue to use the same functions. Guild settings are also mirrored into a dedicated `guild_settings` table. The remaining domain data is temporarily held in a versioned SQLite state record; later roadmap stages will move moderation, economy, progression and scheduled work into dedicated repositories and tables.

PostgreSQL and Cloudflare D1 are not required for this setup.


## Verify and restore

Run `npm run db:verify` to check SQLite integrity, foreign-key constraints, required tables, migration records and the persisted VANTA state payload.

To restore a backup, stop the bot first, then run:

```bash
npm run db:restore -- ./data/backups/vanta-YYYY-MM-DDTHH-MM-SS.sssZ.sqlite
```

The restore script validates the source backup before replacing the configured database. If a target database already exists, it creates and verifies a separate pre-restore safety backup in `DATABASE_BACKUP_DIR`. The restored database is verified again before the command reports success. Keep an independent copy of backups outside the host as well.

After restoring, start VANTA and run `/vanta diagnose` and `/serverhealth`. Never run restore while the bot process is active or while another process has the database open.
