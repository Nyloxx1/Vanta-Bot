# VANTA Control Centre

VANTA is configured from Discord; no website or dashboard is required.

## Commands

- `/vanta overview` — enabled module and command summary.
- `/vanta setup` — guided checklist of common server configuration.
- `/vanta panel` — interactive module and settings browser.
- `/vanta modules` — current module states.
- `/vanta settings module:<module>` — read a module's registered settings.
- `/vanta config` — change a registered setting using validated input.
- `/vanta history` — inspect recent setting changes, including actor and timestamp.
- `/vanta diagnose` — database, gateway and bot permission checks.
- `/vanta help` — contextual command guide.
- `/vanta search` — find a registered VANTA command.

## Interactive settings

The panel is restricted to members with Manage Server, Administrator, or server ownership. Choose a module, then a setting:
- Boolean and integer settings open a modal with validation.
- Channel settings use Discord's channel picker and verify that VANTA can view and send messages there.
- Role settings use Discord's role picker and reject managed, everyone, or roles at/above VANTA's highest role.
- Reset restores the schema's declared default and is recorded as a configuration change.

Every setting definition includes its path, type, default, and validation metadata. New settings should be added to the shared module schema rather than creating feature-specific settings UIs.

## Audit and safety

Configuration changes are stored with guild, module, setting key, actor, previous value, new value and timestamp. Only registered setting keys can be changed. Cross-field XP bounds are validated before saving. The existing history command displays the most recent changes for the current guild only.

The setup checklist is read-only; opening it does not change server configuration. The verification permission wizard remains a separate, explicit workflow.


## Portable configuration backups

- `/vanta export` downloads a versioned JSON backup containing registered boolean and integer settings.
- `/vanta import file:<attachment>` validates the file and shows a read-only diff. The importing administrator must press **Confirm import**; the preview is tied to that administrator and server and expires after five minutes.
- Import writes are applied as one store save and each changed setting receives an audit-history entry. Invalid files and cross-setting validation failures are rejected before any write.
- Channel and role settings are intentionally omitted: Discord resource IDs belong to one server and must be configured separately on the destination server.
- Member data, economy balances, moderation records, workflows, analytics, secrets and server content are never included in these configuration backups.
- Backups are limited to 64 KB. Only known schema keys and their declared value types/ranges are accepted.
