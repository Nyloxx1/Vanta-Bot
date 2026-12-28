# VANTA Automation Templates

Browse templates with `/automation templates`, then create one with `/automation use-template`.

Available templates:
- `welcome` — member-join welcome message.
- `rules` — keyword reply when someone asks about rules.
- `lfg` — keyword reply directing members to LFG.
- `events` — one-time scheduled gaming/community event announcement.
- `giveaway` — keyword reply pointing to giveaways.
- `staff` — keyword reply explaining staff applications.
- `leaderboard` — scheduled leaderboard reminder.
- `community` — scheduled conversation starter.

The template command requires Manage Server (or server ownership), a destination channel and the relevant trigger details. You can override the default message; keyword templates can override their keyword. Scheduled templates require an ISO-8601 timestamp with an explicit timezone, for example `2027-01-02T18:00:00+08:00`.

Every template creates a paused workflow. Use `/automation test` to preview it and `/automation enable` to approve it. Existing workflow quotas, mention suppression and channel permission checks still apply.
