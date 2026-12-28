# VANTA production readiness checklist

This is a release gate, not an instruction to deploy automatically. VANTA remains in local development until the project owner explicitly authorises production deployment.

## Before a release

- [ ] Confirm the exact `main` commit and inspect the merged PR list.
- [ ] Confirm CI passes on Node.js 22 and 26.
- [ ] Install dependencies cleanly on the target runtime with `npm install`.
- [ ] Confirm `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` and optional provider secrets are environment variables, never committed files.
- [ ] Confirm the bot uses one process with a persistent SQLite path.
- [ ] Run `npm run db:migrate`, then `npm run db:verify`.
- [ ] Run `npm run db:backup` and copy a verified backup off-host.
- [ ] Test `npm run db:restore -- <backup>` against a separate staging database before relying on it for production recovery.
- [ ] Register slash commands with `npm run commands:deploy` only when command definitions changed.
- [ ] Confirm bot permissions and role hierarchy with `/serverhealth`.
- [ ] Confirm `/vanta diagnose`, moderation, setup, community posts, LFG, scrims, economy and automation in a private test server.
- [ ] Confirm optional modules (analytics, AI, automation) are enabled only when intentionally configured.
- [ ] Retain the last known-good deployment and database backup for rollback.

## Production safety rules

- Do not run multiple bot instances against the same SQLite database.
- Do not run a database restore while VANTA is online.
- Do not commit `.env`, API keys, database files, or backups.
- AI is disabled by default; enabling it requires an operator-supplied API key/model and explicit per-server setup.
- Alert-only security defaults remain in place unless an administrator deliberately configures a supported action.
- A passing CI build does not replace a real Discord test-server check.
