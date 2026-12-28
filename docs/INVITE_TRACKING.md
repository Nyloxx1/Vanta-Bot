# VANTA Invite Tracking

Invite attribution is a community module feature and is disabled until an administrator configures it.

## Commands
- `/invites setup channel:<channel>` — enable tracking and select an attribution log channel.
- `/invites disable` — stop recording new joins without deleting history.
- `/invites sync` — refresh the current invite-use baseline without changing totals.
- `/invites leaderboard` — show the top inviters.
- `/invites user member:<member>` — show a member's attributed join count.

## Requirements and accuracy
VANTA needs the **Manage Server** permission to fetch invite usage, the **Guild Invites** gateway intent, and View Channel / Send Messages / Embed Links in the configured log channel.

At startup and during setup, VANTA seeds an invite-use baseline. On each member join it compares the current invite counters with the previous snapshot. It attributes the join only when exactly one invite counter increased. If multiple counters increased or none changed, the join is recorded as unknown rather than guessing. This can happen with concurrent joins, vanity URLs, expired/deleted invites or API visibility limitations.

Counts represent confidently attributed joins, not currently retained members. Member departure does not decrement a referrer's total. Repeated join events for the same member are idempotent. Data is persisted per guild, and disabling tracking preserves previous totals.
