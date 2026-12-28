# VANTA Automation Engine

The automation module provides a Discord-native workflow builder. Workflows are guild-scoped, disabled by default and persisted with the existing SQLite-backed app state.

## Supported first-release scope

- Triggers: a keyword in a member message, a member joining, or a one-time scheduled timestamp.
- Action: send a plain message to one configured text channel.
- Dry-run preview before activation.
- Explicit activation by a member with Manage Server (or the server owner).
- Per-workflow cooldown, execution history and one-time scheduled execution.
- No arbitrary code, external URLs, role changes, moderation actions, mass mentions or cross-guild actions.

## Commands

- /automation create — create a paused workflow. Keyword triggers need keyword; scheduled triggers need run_at with an explicit timezone, such as 2027-01-10T18:00:00+08:00.
- /automation list — list workflows in this server.
- /automation test id — preview without executing.
- /automation enable id — explicitly approve and activate.
- /automation disable id — pause immediately.
- /automation history id — inspect recent executions.

Only members with Manage Server (or the server owner) can create, enable or disable workflows. The configured channel must be a text channel where VANTA can view and send messages. Message mentions are suppressed. Each workflow has a 15-second cooldown; the server is limited to 25 workflows. Scheduled workflows run once and disable themselves after a successful send.

## Ready-made templates\n\nUse `/automation templates` to browse eight built-in templates, then `/automation use-template` to select one, choose its destination channel and optionally customise the message or keyword. Scheduled templates also require a timezone-aware `run_at` value. Every template is created paused and still requires a dry run and explicit activation. See [Automation Templates](AUTOMATION_TEMPLATES.md) for the catalogue.\n\n## Operational notes

The scheduler runs in the existing bot process and checks due workflows alongside other recurring jobs. Keep VANTA on one running instance while using its SQLite database. No website, external provider or hosting change is required.


## Approved role assignment action

The workflow builder also supports `assign_role`, but only with the `member_join` trigger. Administrators select one existing role. The workflow remains paused until explicitly enabled. VANTA validates that the role is not @everyone or managed, that it sits below VANTA's highest role, and that VANTA has Manage Roles—both when the workflow is enabled and when it executes. Role assignment is recorded in the workflow execution history. No arbitrary role IDs are accepted at runtime.
