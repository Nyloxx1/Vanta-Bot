# VANTA command permissions

VANTA's permission manager stores server-specific rules in the existing SQLite-backed guild settings. It checks every slash-command execution inside the bot, so channel restrictions do not depend only on Discord's command visibility.

## First-time setup

Run `/permissions setup` as a server owner or member with Manage Server. The recommended baseline leaves ordinary community commands available to members and keeps sensitive command groups staff-restricted.

## Restrict all commands in a channel

For example, to stop members using VANTA commands in `#general`:

```
/permissions channel action: Deny target: all channel: #general
```

An Allow rule is an exception to a matching Deny rule. It does **not** create an allowlist and does not block the command in other channels. For example, to block all commands in `#general` except fun commands:

```
/permissions channel action: Allow target: fun channel: #general
```

To mark a channel as the suggested place for commands without restricting other channels, use:

```
/permissions preferred channel: #bot-commands
```

Use `/permissions clearpreferred` to remove that preference. The preferred channel is informational only; commands continue working elsewhere unless a Deny rule blocks them.

## Role rules

Use `/permissions role` to allow or deny a role for a command or group. A deny rule blocks members with that role; an allow rule can grant access to a VANTA-restricted command group where the underlying command does not require a separate Discord permission.

VANTA's built-in Discord permission checks remain in force for sensitive operations such as bans, server configuration and role management. A VANTA role rule cannot grant Discord permissions the member does not have.

## Review and reset

- `/permissions view` displays saved role rules, channel rules and the preferred command channel.
- `/permissions reset` removes custom VANTA rules and restores the recommended defaults. It does not edit Discord channel overwrites.

Server owners and administrators always bypass VANTA channel restrictions. Moderators also bypass channel restrictions, but they do not automatically gain administrator-only actions.
