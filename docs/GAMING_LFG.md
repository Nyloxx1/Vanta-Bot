# Gaming LFG

VANTA's gaming module provides server-scoped Looking For Group listings.

## Setup
- `/lfg configure channel:<channel>` — choose the text channel where new LFG posts are published. Requires Manage Server.
- VANTA needs View Channel, Send Messages and Embed Links permissions in the configured channel.

## Commands
- `/lfg create game:<game> title:<activity> slots:<2-20> [details:<platform/region/rank>]` — create and automatically publish an interactive post.
- `/lfg list` — show recent open groups.
- `/lfg join id:<LFG-ID>` — join a group from a command.
- `/lfg leave id:<LFG-ID>` — leave a group from a command.
- `/lfg close id:<LFG-ID>` — close a group you created.

## Interactive posts
Each published post includes Join Group, Leave Group and Close Group buttons. Joining updates the original post and sends the host a direct message with the new player's name and updated player count. If the host's DMs are closed, the joining member is told that the notification could not be delivered.

VANTA checks group capacity, duplicate membership, post ownership and whether the listing is still open. The join button is disabled when the group is full; all buttons are disabled after the group closes. The post's channel and message IDs are stored in SQLite so buttons continue working after a bot restart. Existing command-based join, leave and close actions also update the published post.

The host counts as one slot. Each member can join a listing once. A host can have up to three open listings. If the host leaves, the listing closes automatically. Listings are scoped to the server and stored in the persistent bot database.

This is the first gaming feature; team rosters, tournaments, scrims and scheduled events are separate roadmap work.
