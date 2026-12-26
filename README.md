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

VANTA currently runs locally. Your PC must remain on and connected for the bot to stay online.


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
The repository now includes the first dashboard milestone: a minimal React/Vite interface, an Express API, Discord OAuth2 sign-in, and a multi-server picker. The server list is limited to guilds where the signed-in user has Manage Server or Administrator permissions. Server data is not yet editable from the dashboard; management modules are being added in later milestones.

### Dashboard setup
1. In the Discord Developer Portal, open your VANTA application and copy its OAuth2 client secret.
2. Add `DASHBOARD_CLIENT_SECRET` and a long random `SESSION_SECRET` to your local `.env`. Do not commit `.env`.
3. Add this exact redirect URL under OAuth2 → Redirects: `http://localhost:3001/api/auth/callback`.
4. Run `npm install`.
5. In one terminal run `npm run dashboard:server`.
6. In a second terminal run `npm run dashboard:client`.
7. Open `http://localhost:5173` and choose **Continue with Discord**.

The dashboard API runs on port 3001 and the Vite development site on port 5173. The API uses an in-memory session store for local development; configure a persistent session store and HTTPS before public production hosting. Discord OAuth secrets remain on the server and are never sent to the browser.

### Dashboard status
- Implemented: Discord OAuth2 login, state validation, logout, authenticated session, manageable-server discovery, minimal dark interface and server selection.
- Not implemented yet: editable server settings, moderation controls, economy pages, persistent dashboard sessions, PostgreSQL, role/channel management UI, production hosting.
