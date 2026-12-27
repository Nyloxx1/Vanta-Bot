# VANTA

VANTA is a modular all-in-one Discord community bot. The bot runs independently; no website or dashboard is required.

## Requirements
- Node.js 20 or newer
- A Discord application and bot from the Discord Developer Portal

## Setup
1. Clone or pull this repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and fill in the token, application ID and optional test guild ID. The SQLite database defaults to `data/vanta.sqlite`.
4. In the Discord Developer Portal, open **Bot → Privileged Gateway Intents** and enable **Server Members Intent** and **Message Content Intent**. These are required for welcome/join events, message logging and automod. VANTA also listens for voice-state events for temporary voice rooms.
5. Invite VANTA with the `bot` and `applications.commands` scopes. Grant the permissions needed by the modules you use; do not grant Administrator by default.
6. Run `npm run commands:deploy`.
7. Run `npm run dev`.

## Current command groups

### General and information
`/ping`, `/botinfo`, `/help`, `/serverinfo`, `/userinfo`, `/avatar`

### Moderation
`/warn`, `/warnings`, `/clearwarnings`, `/timeout`, `/untimeout`, `/kick`, `/ban`, `/purge`, `/modlogs`

### Channel management
`/slowmode`, `/lock`, `/unlock`, `/channels`, `/tempvoice`
- Use `/channels roles` to assign your member and staff roles before creating private layouts.
- `/channels create` and `/channels category` create channels with public, member, staff-only or announcement permissions.
- `/channels template` creates a styled gaming, community or minimal layout. It requires a configured staff role and an explicit confirmation.
- `/channels rename` restyles a channel with an emoji prefix. `/channels delete` requires a separate confirmation.
- Channel and category names automatically receive a matching emoji when no custom emoji is supplied (for example, `red` → 🔴 and `pc` → 🖥️).

### Self roles
`/selfroles add`, `/selfroles remove`, `/selfroles panel`, `/selfroles list`
- Admins add only approved roles to the self-role list.
- `/selfroles panel` posts a public panel with buttons. Members press a role button to add or remove that role.
- VANTA only assigns roles below its highest role and never exposes every server role to members. Up to 25 roles can be configured.

### Automod and setup
`/automod`, `/filterword`, `/setlogs`, `/setwelcome`, `/autorole`, `/setbirthdays`, `/configure`

### Community
`/poll`, `/announce`, `/say`, `/setsuggestions`, `/suggest`, `/embedbuilder`

### Server tools
`/serverhealth`, `/raidprotection`, `/levelconfig`, `/tempvoice`
- `/serverhealth` checks VANTA's core permissions and common configuration gaps.
- `/raidprotection` configures join-spike and young-account alerts. It alerts staff only; it does not automatically punish or lock out members.
- `/levelconfig` adjusts XP ranges/cooldowns and configures role rewards at specified levels.
- `/tempvoice setup` configures a join-to-create voice channel. VANTA creates a room for each member and removes tracked rooms when empty. VANTA needs **Manage Channels** and **Move Members**.

## Automod
Use `/automod` to enable/disable filtering, block Discord invite links, and configure mention and message-spam limits. Use `/filterword` to maintain blocked words. When enabled, VANTA checks messages for configured invite links, excessive mentions, filtered words and repeated-message bursts. Automod actions are written to moderation cases and the configured log channel.

## Logging and welcome messages
Use `/setlogs` to choose the channel for deleted/edited message and member join/leave logs, plus automod actions. Use `/setwelcome` to configure a welcome channel and message. Supported placeholders are `{user}`, `{server}`, and `{count}`. Use `/autorole` to give new members a role automatically. Use `/setbirthdays` to choose a birthday announcement channel; members can save their month and day with `/birthday`.

## Persistence and safety
- Warnings, moderation cases and per-server settings are stored in `data/store.json`.
- Back up the data folder if you need to preserve records.
- Keep credentials in local `.env`; never commit tokens.
- Moderation commands use Discord permission gates and check bot hierarchy where applicable.
- Server settings are isolated by guild ID.
- Economy and inventory are enabled for small servers. Trading and multi-instance transactional storage are not implemented.

## Current implementation notes
- Temporary voice room IDs and per-server channel/level/raid settings are stored in SQLite.
- Self-role allowlists are stored per server; existing settings are preserved.
- Embed builder previews are ephemeral and expire after five minutes; confirm before posting.
- Raid protection is alert-only. It deliberately does not automatically ban, timeout or lockdown members.
- Channel template creation is not destructive; it adds channels and never deletes existing channels.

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
- SQLite is intended for a single running bot process. Back up the database regularly and confirm Wispbyte's storage is persistent before switching the live bot.
- Reminders and giveaway timers are processed by the running bot; keep the bot process online.
- Birthday announcements use the host's UTC date and are sent once per member per calendar day.
- Trading, crafting, pet progression, PostgreSQL migration remain future work.


## Module configuration
Use `/modules list` to view VANTA modules and `/modules enable` or `/modules disable` to configure them per server. These commands require Manage Server. See [docs/MODULES.md](docs/MODULES.md) for module behaviour and included commands.
