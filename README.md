# VANTA

VANTA is a modular all-in-one Discord community bot with an early multi-server dashboard foundation.

## Requirements
- Node.js 20 or newer
- A Discord application and bot from the Discord Developer Portal

## Local setup
1. Clone the repository and run `npm install`.
2. Copy `.env.example` to `.env` and fill in the bot token and application ID.
3. In Discord Developer Portal → Bot → Privileged Gateway Intents, enable Server Members Intent and Message Content Intent.
4. Invite VANTA with the `bot` and `applications.commands` scopes. Grant only the permissions required by the modules you use.
5. Run `npm run commands:deploy` once to register slash commands.
6. Run `npm run dev`.

## Wispbyte deployment (bot + dashboard in one Node server)
VANTA starts the Discord bot and the Express dashboard from the same Node.js process. This avoids running a second bot instance. The dashboard binds to `0.0.0.0` and uses Wispbyte's assigned `PORT` when available, falling back to `DASHBOARD_PORT`.

1. Push/merge the dashboard branch, then connect the repository to your Wispbyte Node.js server or upload the project files.
2. Use a Node.js 20+ Docker image.
3. Ensure the server has a public web port allocated. If Wispbyte exposes it as `PORT`, VANTA reads it automatically; otherwise set `DASHBOARD_PORT` to the allocated port in Startup.
4. Set these values in Wispbyte → your server → Startup → Environment Variables:
   - `DISCORD_TOKEN` — your bot token
   - `DISCORD_CLIENT_ID` — your Discord application ID
   - `DASHBOARD_CLIENT_SECRET` — the OAuth2 client secret from the same Discord application
   - `DASHBOARD_REDIRECT_URI` — `https://YOUR-PUBLIC-DASHBOARD-DOMAIN/api/auth/callback`
   - `SESSION_SECRET` — a long random secret (32+ random bytes)
   - `NODE_ENV` — `production`
   - `LOG_LEVEL` — `info`
5. In Discord Developer Portal → OAuth2 → Redirects, add the exact same HTTPS callback URL from step 4.
6. Install dependencies and build the frontend:
   ```sh
   npm install
   npm run dashboard:build
   ```
7. Set the Wispbyte startup command to `npm start` and start the server.
8. Check the console for both `VANTA is online` and `[dashboard] Listening`. Visit the public dashboard URL and test Discord sign-in.

Do not use `npm run dashboard:server` alongside `npm start` on the hosted instance: the bot process already starts the dashboard. The standalone dashboard command is for local dashboard-only testing.

### Storage and database
- VANTA's current bot data remains in `data/store.json`; do not delete or replace this file during deployment.
- Dashboard sessions are stored as files under `data/sessions`, so they survive normal process restarts as long as Wispbyte preserves the project files.
- No database is required for this deployment. Back up the `data` folder and keep a copy outside the host.
- A PostgreSQL/MariaDB migration can be added later if your plan includes a database. The current JSON store is still a small single-process store, not safe for multiple bot instances or concurrent writers.

### Important hosting notes
- Wispbyte's free servers have resource and inactivity limits; check your plan's RAM/disk limits. The dashboard and bot share the same Node process and memory.
- Use a public HTTPS domain/subdomain for OAuth in production. Do not use localhost as the production redirect.
- Keep all secrets in Startup environment variables, never in GitHub or source files.
- Wispbyte free servers require periodic client-panel logins to remain active; check the provider's current rules.

## Dashboard status
Implemented: Discord OAuth2 login, OAuth state validation, logout, persistent file-backed sessions, manageable-server discovery, responsive dark interface and server selection.
Not implemented yet: editable server settings, moderation controls, economy pages, PostgreSQL/MariaDB integration, role/channel management UI, production testing on Wispbyte.
