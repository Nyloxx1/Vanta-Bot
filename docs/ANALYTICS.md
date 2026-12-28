# VANTA Analytics

Analytics is an opt-in module. A server administrator must enable it with `/modules enable analytics` before collection begins.

## What is collected

VANTA stores daily, guild-scoped totals for:
- Messages sent by non-bot members (messages removed by automod are not counted).
- Members who joined the server.

It does **not** store message text, channel IDs, user IDs, usernames, or per-member activity histories for these reports. Dates are stored as UTC calendar days.

## Commands

- `/analytics overview days:7` — show aggregate activity for the last 7 or 30 days.
- `/analytics retention` — view the current retention period.
- `/analytics retention days:30` — set retention to 7–90 days.
- `/analytics purge confirm:true` — immediately delete this server's records older than its retention period.
- `/analytics health` — show a configuration health score based on VANTA's key permissions and server setup warnings.

The default retention is 30 days. Expired records are automatically purged by the background scheduler at least once per day. Retention settings and activity data are stored in SQLite and isolated by guild.

## Privacy and limitations

Analytics is disabled by default. Disabling the module stops new activity collection; it does not delete existing records. Use the purge command to remove expired records immediately. The health score is a configuration diagnostic, not a guarantee that a server is secure. No external analytics provider or AI service is contacted.
