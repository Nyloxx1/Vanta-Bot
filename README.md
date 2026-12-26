# VANTA

VANTA is a modular, all-in-one Discord community bot. The first milestone is a reliable local bot with slash commands; moderation, community tools, economy/collectibles and a web dashboard will be added in stages.

## Requirements
- Node.js 20 or newer
- A Discord application and bot from the [Discord Developer Portal](https://discord.com/developers/applications)

## Setup
1. Clone this repository.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Fill in `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`. Optionally set `DISCORD_GUILD_ID` to your test server ID.
5. Invite the bot using the `bot` and `applications.commands` scopes. Grant only the permissions required by enabled features.
6. Run `npm run commands:deploy`.
7. Run `npm run dev`.

## Current commands
- `/ping` — check response time and Discord API latency.
- `/botinfo` — show runtime and bot information.

## Project principles
- Keep secrets in local environment variables; never commit tokens.
- Check both user and bot permissions before moderation actions.
- Isolate all server-specific data by guild ID.
- Use database transactions for economy, inventory and trading.
- Build features as separate modules with tests and clear error handling.
- Do not claim a feature is implemented until it works end-to-end.

## Roadmap
1. Bot foundation and command registry.
2. Moderation and audit logging.
3. Community tools and automod.
4. Economy, inventory, collectibles, pets and games.
5. Express API and Discord OAuth2 dashboard.
6. Testing, documentation and production hosting.

VANTA currently runs locally. Your PC must remain on and connected for the bot to stay online.
