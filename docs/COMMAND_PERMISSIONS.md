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

## Restrict public bot responses to selected channels

This is separate from command-use restrictions. Ephemeral replies remain available anywhere. When a command tries to send a public interaction response outside the allowed list, VANTA converts that response into a private reply and explains why.

Add the channels where public command responses are allowed:

```
/permissions publicchannel action: Add to allowed public-response channels channel: #bot-commands
```

Repeat for each permitted channel. The first Add creates an allowlist, so public responses become private everywhere except the channels you add. Remove only removes a channel from an existing allowlist. If public responses are currently unrestricted, Remove makes no change and explains that you must add channels first; it will not accidentally lock public responses out of every channel. To remove the restriction and allow public command responses everywhere again, use:

```
/permissions clearpublicchannels
```

When the restriction is configured, public command responses outside the list are converted to ephemeral responses. Explicitly ephemeral responses are unaffected.

This currently governs slash-command and VANTA component interaction responses. When a component tries to update its original message outside an allowed channel, VANTA responds privately instead; the original public message is left unchanged. It does not redirect or suppress automated welcome messages, scheduled reminders, logs, giveaway announcements, or other messages sent directly to channels by background tasks.

## Role rules

Use `/permissions role` to allow or deny a role for a command or group. A deny rule blocks members with that role; an allow rule can grant access to a VANTA-restricted command group where the underlying command does not require a separate Discord permission.

VANTA's built-in Discord permission checks remain in force for sensitive operations such as bans, server configuration and role management. A VANTA role rule cannot grant Discord permissions the member does not have.

## Review and reset

- `/permissions view` displays saved role rules, channel rules, the preferred command channel and public-response channel allowlist.
- `/permissions reset` removes custom VANTA rules and restores the recommended defaults. It does not edit Discord channel overwrites.

Server owners and administrators always bypass VANTA channel restrictions. Moderators also bypass channel restrictions, but they do not automatically gain administrator-only actions.

## Community event permissions

- Members can create events and RSVP using the published buttons. Event hosts can cancel their own events.
- Members with **Manage Events** or **Manage Server** can cancel any event and use `/event attendance` to mark a registered attendee present or absent.
- RSVP capacity and waitlist promotion are handled by the bot's persistent event store.
