# VANTA

VANTA is a modular, all-in-one Discord community bot with a dark purple identity.

## Requirements
- Node.js 20 or newer
- A Discord application and bot from the [Discord Developer Portal](https://discord.com/developers/applications)

## Setup
1. Clone this repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env` in the project root.
4. Fill in `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and your test server's `DISCORD_GUILD_ID`.
5. Invite with the `bot` and `applications.commands` scopes. Grant only permissions required by the commands you plan to use.
6. Run `npm run commands:deploy`.
7. Run `npm run dev`.

## Implemented commands
- `/ping` — response and Discord API latency.
- `/botinfo` — bot runtime and server information.
- `/help` — list loaded commands.
- `/serverinfo` — server overview.
- `/userinfo` — member account and role details.
- `/avatar` — display a user's avatar.
- `/warn` and `/warnings` — issue and view persistent warnings.
- `/timeout` — timeout a member.
- `/kick` — kick a member.
- `/ban` — ban a user.
- `/purge` — bulk-delete recent messages.

Warnings and moderation case records are stored in a local `data/store.json` file created on first run. Back up this file if you need to preserve the records. Do not commit secrets or personal server data.

## Safety and design
- Keep credentials in local `.env`; never commit tokens.
- Moderation commands have Discord permission gates and check whether VANTA can act on the target.
- Server data is keyed by guild ID.
- Economy, inventory and trading must use atomic database transactions before those systems are enabled.
- Features are added in tested stages; a roadmap item is not an implemented feature.

## Roadmap
1. Foundation, command loader and persistent moderation records.
2. Remaining moderation tools, audit logging and automod.
3. Welcome/goodbye, roles, tickets, polls, suggestions and giveaways.
4. Economy, inventory, collectibles, pets, crafting and games.
5. Express API and Discord OAuth2 dashboard.
6. Automated tests, hardening and production hosting.

VANTA currently runs locally. Your PC must remain on and connected for the bot to stay online.
