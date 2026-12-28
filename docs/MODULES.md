# VANTA modules

VANTA modules let each Discord server enable or disable groups of commands and related event behaviour independently.

## Commands

- `/modules list` — show modules and their current status.
- `/modules enable module:<module>` — enable a module in this server.
- `/modules disable module:<module>` — disable a module in this server.

These commands require **Manage Server**. The `core` module is always enabled so help, command discovery and essential bot commands remain available.

## Initial modules

| Module | Includes |
|---|---|
| Core | Help, command search, ping and bot information |
| Server management | Configuration, channels, roles, onboarding and temporary voice |
| Moderation | Warnings, cases, timeouts, kicks, bans and purge |
| Security | Automod, word filters and raid alerts |
| Community | Announcements, polls, suggestions, tickets, birthdays, giveaways and RSVP events |
| Gaming | LFG listings, gaming profiles, teams and tournaments |
| Progression | XP, ranks and leaderboards |
| Economy | Coins, daily/work rewards, transfers, shop, inventory and pets |
| Fun | Mini-games and entertainment commands |

## Behaviour and safety

- Existing servers keep modules enabled by default, preserving their current command availability.
- A saved switch applies only to its own guild; changing one server does not affect another.
- Disabling a module preserves its stored data.
- Core commands remain available so administrators can re-enable modules.
- Security module disablement stops VANTA's automod and raid-alert event processing; it does not change Discord's own AutoMod settings.
- Server-management disablement pauses VANTA's welcome, autorole, verification-role and temporary-voice event automation.
- Progression disablement pauses XP awards from messages.
- This first registry is a command/event availability layer. Fine-grained per-feature settings and module lifecycle hooks are subsequent architecture work.
