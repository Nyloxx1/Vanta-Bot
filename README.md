# VANTA

VANTA is a modular, all-in-one Discord community bot built with JavaScript, Discord.js v14 and SQLite. It runs directly as a bot; **a website or dashboard is not required**.

## Requirements

- Node.js 22.12.0 or newer (Node.js 26 is supported).
- A Discord application and bot token from the Discord Developer Portal.
- Persistent storage for the SQLite database when hosted.

## Setup

1. Clone the repository and install dependencies with `npm ci` (or `npm install`).
2. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`. Set `DISCORD_GUILD_ID` when deploying commands to a development server.
3. In the Discord Developer Portal, enable the **Server Members Intent** and **Message Content Intent** if you use the features that require them.
4. Invite the bot with the `bot` and `applications.commands` scopes. Grant only the Discord permissions needed by the modules you enable.
5. Register slash commands with `npm run commands:deploy`.
6. Start locally with `npm run dev`, or use `npm start` in production.

## Command layout

VANTA uses grouped slash commands so related actions are kept under one root command. Examples:

- `/bot ping`, `/bot info`
- `/moderation ban`, `kick`, `warn`, `timeout`, `untimeout`, `warnings`, `modlogs`, `purge`
- `/server info`, `health`, `autorole`, `setlogs`, `setwelcome`, `setsuggestions`, `setbirthdays`, `lock`, `unlock`, `slowmode`
- `/security automod`, `filterword`, `antinuke`, `massmention`, `threatmonitor`
- `/community announce`, `birthday`, `remind`, `suggest`, `poll`, `giveaway`
- `/levels rank`, `leaderboard`
- `/economy balance`, `daily`, `work`, `pay`, `shop`, `buy`, `inventory`, `pet`, `history`
- `/reputation give`, `view`, `leaderboard`, `privacy`, plus staff-only `review` and `remove` moderation tools
- `/fun coinflip`, `dice`, `choose`, `rps`, `say`, `avatar`, `userinfo`, `embedbuilder`
- `/ticket open`, `/ticket close`

The Discord-native control centre includes `/vanta setup`, `/vanta panel`, `/vanta history`, `/vanta diagnose` and `/vanta help` for guided configuration, interactive settings and audited changes. See [Control Centre documentation](docs/CONTROL_PLANE.md).\n\nAdditional command roots include `/teams` (persistent rosters), `/tournament` (registration and confirmed brackets), `/achievements` (badge progress), `/quests` (daily and weekly goals with claimable V-Coins rewards), `/application` (member applications and staff review), `/confession` (anonymous submissions with staff approval), `/help`, `/vanta`, `/configure`, `/channels`, `/rolemanager`, `/snapshot`, `/appeal`, `/lfg`, `/modules`, `/permissions`, `/selfroles`, `/tempvoice`, `/levelconfig` and `/raidprotection`. Use `/help` in Discord for the current command browser.

## Main systems

- **Moderation and security:** moderation actions and case history, automod filters, raid-protection and anti-nuke alerts, plus an alert-only threat monitor for role, webhook and bot changes.
- **Server management:** channel tools, role organization and starter-role creation, welcome/log configuration, temporary voice rooms and server snapshots.
- **Community:** tickets, polls, suggestions, announcements, birthdays, reminders, giveaways, applications, anonymous confessions and a configurable starboard.
- **Gaming:** Advanced LFG listings with platform, region, rank, tags and automatic expiry; persistent teams; single-elimination tournaments with opponent-confirmed match results.
- **Music:** `/music` searches and streams Audius tracks into Discord voice with a per-server queue, pause/resume, skip, shuffle and repeat. See [Music setup and provider notes](docs/MUSIC.md).
- **Progression and economy:** XP, member profiles, earned level badges, reputation endorsements and leaderboards with privacy controls, configurable seasonal XP and milestone rewards, V-Coins with a transaction history, daily and weekly quests with claimable rewards, daily rewards, work, payments, shop items, inventories and pets.
- **Permissions:** configure role-based command access, restrict commands by channel, choose preferred command channels, and control where public command responses may appear. Explicitly ephemeral responses remain private and can be used in any channel.
- **Modules:** enable or disable supported feature modules per server. Disabling a module does not delete its stored data.

## Storage and backups

VANTA uses SQLite through `better-sqlite3`. The default database path is `./data/vanta.sqlite`; backups default to `./data/backups`. You can override these with:

```env
DATABASE_PATH=./data/vanta.sqlite
DATABASE_BACKUP_DIR=./data/backups
```

Useful commands:

- `npm run db:migrate` — run the one-time legacy JSON import when needed.
- `npm run db:backup` — create and integrity-check a timestamped SQLite backup.
- `npm run check` — validate JavaScript syntax and slash-command definitions.
- `npm test` — run the automated test suite.

The SQLite adapter is designed for **one running bot process** using the database file. Keep the database on persistent storage, back it up before host rebuilds, and do not share one SQLite file between multiple bot instances. See [Database and Wispbyte setup](docs/DATABASE_AND_WISPBYTE.md).

- **Automation templates:** `/automation templates` browses eight ready-made workflows; `/automation use-template` creates a customised, paused workflow for welcome messages, rules, LFG, events, giveaways, staff applications, leaderboards and community prompts.\n\n## Hosting and security

VANTA can run on a supported host such as Wispbyte; your PC does not need to stay on while it is hosted. Confirm that the host's storage persists across restarts and rebuilds before relying on it for production data.

Keep credentials in your local `.env` file and never commit tokens, database files or backups. Do not grant Administrator to the bot by default; give it the permissions required by the features you actually use.


### Automation engine\n\n- `/automation create` builds a paused workflow with a keyword, member-join or one-time scheduled trigger.\n- `/automation test` previews without running; `/automation enable` explicitly approves; `/automation disable` pauses.\n- `/automation list` and `/automation history` show server-scoped workflows and execution outcomes.\n- The first release only sends plain messages to one configured channel. It does not execute code, assign roles or perform moderation actions.\n- Workflows are limited to 25 per server, have a 15-second per-workflow cooldown and a 100-run-per-hour server quota.\n\n### Community events

- `/event create` publishes an event with RSVP buttons, capacity limits, waitlists and an optional reminder.
- `/event list` shows upcoming events. Hosts and staff can use `/event cancel`; staff can use `/event attendance` to record attendance.
- `/profile edit` also supports an in-game username/player ID and main rank.
