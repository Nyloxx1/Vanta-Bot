# VANTA Discord Control Centre

The `/vanta` command is the command-first administration entry point. It does not require a website or dashboard.

## Commands

| Command | Access | Purpose |
|---|---|---|
| `/vanta overview` | Server members | Show VANTA's module and command overview. |
| `/vanta modules` | Server members | List modules and their enabled state. |
| `/vanta settings module:<module>` | Server members | View registered settings for a module. |
| `/vanta config module:<module> setting:<setting> value:<value>` | Manage Server | Change a registered, validated setting. |
| `/vanta history` | Manage Server | Review recent configuration changes. |
| `/vanta diagnose` | Manage Server | Check database connectivity, gateway ping, module state and basic bot permissions. |
| `/vanta search command:<name>` | Server members | Search for a VANTA command (retains the previous command finder). |

Module and setting names use autocomplete. Configuration values are parsed using the registered setting type:
- Boolean: `true` / `false` (also accepts on/off and yes/no).
- Integer: whole number within the setting's declared range.
- Channel: channel mention or channel ID; the channel must exist in the current server and VANTA must be able to view and send messages there.

## Currently registered settings

- **Security:** automod enabled, invite blocking, mention limit, raid protection enabled, raid threshold and minimum account age, anti-nuke alert threshold/window, and mass-mention protection settings.
- **Server management:** welcome and log channels.
- **Community:** suggestions and birthday announcement channels.
- **Progression:** minimum XP, maximum XP and XP cooldown.

These settings update the same guild-scoped settings consumed by the existing modules. They do not create duplicate configuration stores.

## Audit history

Successful setting changes record the guild, actor, module, setting key, previous value, new value and timestamp. History is scoped to the current guild. The audit collection is stored in VANTA's existing SQLite-backed state and capped at the most recent 1,000 events globally to prevent unbounded growth.

## Safety

- Configuration changes require Manage Server (or Administrator / server ownership).
- Unregistered setting keys are rejected.
- Integer bounds and value types are checked before saving.
- Channel settings are checked against the current guild and VANTA's channel permissions.
- Minimum XP cannot exceed maximum XP, and maximum XP cannot be lower than minimum XP.
- The previous `/vanta` command finder remains available as `/vanta search`.
- This control centre does not deploy VANTA or change any host configuration.


## Stage 2 — Moderation, Modmail & Security (in progress)

- `/modnote add` and `/modnote list` store private, guild-scoped staff notes. Members are not notified; note lookups are ephemeral.
- `/modlogs` searches the moderation timeline by member, case reference and action type. New cases receive stable case references; older cases remain readable.
- `/modmail setup` configures a staff role and optional category. `/modmail open` creates a private member/staff conversation channel, and `/modmail close` closes it while preserving staff access to the transcript.
- Modmail channels deny visibility to @everyone and grant access only to the opener, configured staff role and VANTA.
- `/security antinuke` configures destructive audit-log detection. It starts enabled with an alert-only policy and never automatically bans, kicks, strips roles or changes server settings. The bot needs the Guild Moderation gateway intent, View Audit Log permission and a configured `logChannelId` to deliver alerts.
- `/security massmention` configures combined user/role/everyone mention limits and optional @everyone/@here blocking. It is disabled by default and staff with Manage Messages or Administrator bypass it.
- Join-burst and young-account signals remain staff alerts only. Account age alone never triggers punishment.
