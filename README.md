# VANTA

VANTA is a modular all-in-one Discord community bot.

## Requirements
- Node.js 20 or newer
- A Discord application and bot from the Discord Developer Portal

## Setup
1. Clone or pull this repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in the token, application ID and optional test guild ID.
4. In the Discord Developer Portal, open **Bot → Privileged Gateway Intents** and enable **Server Members Intent** and **Message Content Intent**. These are required for welcome/join events, message logging and automod.
5. Invite VANTA with the `bot` and `applications.commands` scopes. Grant the permissions needed by the modules you use; do not grant Administrator by default.
6. Run `npm run commands:deploy`.
7. Run `npm run dev`.

## Current command groups

### General and information
`/ping`, `/botinfo`, `/help`, `/serverinfo`, `/userinfo`, `/avatar`

### Moderation
`/warn`, `/warnings`, `/clearwarnings`, `/timeout`, `/untimeout`, `/kick`, `/ban`, `/purge`, `/modlogs`

### Channel management
`/slowmode`, `/lock`, `/unlock`

### Automod and setup
`/automod`, `/filterword`, `/setlogs`, `/setwelcome`

### Community
`/poll`, `/announce`, `/say`, `/setsuggestions`, `/suggest`

## Automod
Use `/automod` to enable/disable filtering, block Discord invite links, and set a mention limit. Use `/filterword` to maintain blocked words. When enabled, VANTA checks messages for configured invite links, excessive mentions, filtered words and repeated-message bursts. Automod actions are written to moderation cases and the configured log channel.

## Logging and welcome messages
Use `/setlogs` to choose the channel for deleted/edited message and member join/leave logs, plus automod actions. Use `/setwelcome` to configure a welcome channel and message. Supported placeholders are `{user}`, `{server}`, and `{count}`.

## Persistence and safety
- Warnings, moderation cases and per-server settings are stored in `data/store.json`.
- Back up the data folder if you need to preserve records.
- Keep credentials in local `.env`; never commit tokens.
- Moderation commands use Discord permission gates and check bot hierarchy where applicable.
- Server settings are isolated by guild ID.
- Economy, inventory and trading are not enabled yet; they need transactional storage to prevent duplication and race conditions.

## Remaining roadmap
1. Role menus, autoroles, tickets, giveaways and temporary voice channels.
2. Economy, inventory, collectibles, pets, crafting and games.
3. Express API and Discord OAuth2 web dashboard.
4. Automated tests, hardening, database migration and persistent hosting.

VANTA can run on a supported Node.js host such as Wispbyte. Your PC does not need to stay on when the bot is hosted.


## Added feature modules

### Economy and collectibles
- `/balance`, `/daily`, `/work`, `/pay`, `/shop`, `/buy`, `/inventory`, `/pet`, `/leaderboard`
- Each server has its own V-Coins and inventory. New accounts start with 100 V-Coins.
- Shop collectibles currently include Void Crystal, Neon Token, Shadow Fragment, Phantom Mask and VANTA Core.
- Companion choices: Byte the Fox, Pip the Cat, Moss the Slime and Scout the Owl.

### Progression and fun
- `/rank` tracks XP earned by chatting (15–25 XP, with a one-minute per-member cooldown).
- `/coinflip`, `/dice`, `/choose`, `/rps`

### Community tools
- `/remind` schedules a reminder while the bot is online.
- `/birthday` saves a month/day for a member.
- `/giveaway` starts a reaction-entry giveaway and automatically selects a winner when it ends.
- `/ticket` and `/ticket-close` create and close private support channels.

### Important limitations
- JSON storage is suitable for a small single-PC setup, not heavy multi-instance hosting. Back up `data/store.json`.
- Reminders and giveaway timers are processed by the running bot; keep the PC and bot process online.
- Birthday dates are stored, but automatic birthday announcements are not yet implemented.
- Trading, crafting, pet progression, role menus, dashboard/OAuth, PostgreSQL migration and automated integration tests remain future work.


## VANTA dashboard (early foundation)
The repository includes a minimal React/Vite dashboard, an Express API, Discord OAuth2 sign-in, and a multi-server picker. The server list is limited to guilds where the signed-in user has Manage Server or Administrator permissions. Server data is not yet editable from the dashboard.

### Local dashboard development
1. Set `DASHBOARD_CLIENT_SECRET` and a long random `SESSION_SECRET` in `.env`.
2. Add `http://localhost:3001/api/auth/callback` under Discord Developer Portal → OAuth2 → Redirects.
3. Run `npm install`, then `npm run dashboard:build`.
4. Run `npm run dev` to start the bot and dashboard together, or `npm run dashboard:server` to run only the dashboard API.
5. Open `http://localhost:3001`.

For the Vite hot-reload workflow, run `npm run dashboard:client` in a second terminal and open `http://localhost:5173`.

### Wispbyte deployment (bot + dashboard together)
1. Use a Node.js 20+ server and ensure its primary/public web port is available.
2. Connect this repository or upload the project files.
3. In Wispbyte → Startup → Environment Variables, set:
   - `DISCORD_TOKEN` — your bot token
   - `DISCORD_CLIENT_ID` — your Discord application ID
   - `DASHBOARD_CLIENT_SECRET` — OAuth2 client secret from the same Discord application
   - `DASHBOARD_REDIRECT_URI` — the exact HTTPS callback URL, e.g. `https://YOUR-SUBDOMAIN/api/auth/callback`
   - `SESSION_SECRET` — a long random secret
   - `NODE_ENV=production`
   - `LOG_LEVEL=info`
   - If Wispbyte does not provide `PORT` automatically, set `DASHBOARD_PORT` to the primary port shown in the panel.
4. Add the exact same callback URL in Discord Developer Portal → OAuth2 → Redirects.
5. Build the frontend before starting:
   ```sh
   npm install --include=dev
   npm run dashboard:build
   ```
6. Set the Wispbyte startup command to `npm start`. The same Node process starts the Discord bot and dashboard API. The dashboard binds to `0.0.0.0` and listens on `PORT` or `DASHBOARD_PORT`.
7. Confirm the console shows both the bot online message and `[dashboard] Listening`. Open the server's public address/subdomain to test login.

Do not start `npm run dashboard:server` as a second process on the hosted bot server; `npm start` already starts it.

### Storage and current limits
- Existing bot data remains in `data/store.json`. Do not delete it during deployment.
- Dashboard login sessions are file-backed under `data/sessions` and survive normal restarts while Wispbyte preserves the server files.
- No external database is required for this first deployment. Back up the entire `data` folder.
- JSON storage is still a small single-process store; it is not designed for multiple bot instances or concurrent writers. PostgreSQL/MariaDB support can be added later if your hosting plan provides a database.
- Wispbyte free hosting has resource and inactivity limits. The bot and dashboard share the same RAM and CPU allocation.
- Use a Wispbyte HTTPS subdomain for OAuth if available. A raw IP:port endpoint may only provide HTTP, which is not suitable for a production OAuth callback requiring HTTPS.

### Dashboard status
Implemented: Discord OAuth2 login, OAuth state validation, logout, file-backed sessions, manageable-server discovery, responsive dark UI and server selection.
Not implemented yet: editable server settings, moderation controls, economy pages, database integration, role/channel management UI and production testing on Wispbyte.
