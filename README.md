# VANTA

VANTA is a modular all-in-one Discord community bot. The bot runs independently; no website or dashboard is required.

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
`/automod`, `/filterword`, `/setlogs`, `/setwelcome`, `/autorole`, `/setbirthdays`, `/configure`

### Community
`/poll`, `/announce`, `/say`, `/setsuggestions`, `/suggest`

## Automod
Use `/automod` to enable/disable filtering, block Discord invite links, and set a mention limit. Use `/filterword` to maintain blocked words. When enabled, VANTA checks messages for configured invite links, excessive mentions, filtered words and repeated-message bursts. Automod actions are written to moderation cases and the configured log channel.

## Logging and welcome messages
Use `/setlogs` to choose the channel for deleted/edited message and member join/leave logs, plus automod actions. Use `/setwelcome` to configure a welcome channel and message. Supported placeholders are `{user}`, `{server}`, and `{count}`. Use `/autorole role` to give new members a role automatically. Use `/setbirthdays` to choose a birthday announcement channel; members can save their month and day with `/birthday`.

## Persistence and safety
- Warnings, moderation cases and per-server settings are stored in `data/store.json`.
- Back up the data folder if you need to preserve records.
- Keep credentials in local `.env`; never commit tokens.
- Moderation commands use Discord permission gates and check bot hierarchy where applicable.
- Server settings are isolated by guild ID.
- Economy, inventory and trading are not enabled yet; they need transactional storage to prevent duplication and race conditions.

## Remaining roadmap
1. Role menus, temporary voice channels and richer ticket workflows.
2. Economy, inventory, collectibles, pets, crafting and games.
3. Automated tests, hardening, database migration and persistent hosting.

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
- `/ticket` and `/ticket-close` create and close private support channels. `/autorole` assigns a configured role to new members, and `/setbirthdays` enables automatic birthday announcements.

### Important limitations
- JSON storage is suitable for a small single-PC setup, not heavy multi-instance hosting. Back up `data/store.json`.
- Reminders and giveaway timers are processed by the running bot; keep the PC and bot process online.
- Birthday announcements use the host's UTC date and are sent once per member per calendar day.
- Trading, crafting, pet progression, role menus, PostgreSQL migration and automated integration tests remain future work.
