# VANTA Staff Safety

## Private moderator notes

- `/modnote add user:<member> note:<text>` stores a private staff note, limited to 1,000 characters.
- `/modnote list user:<member>` shows the latest active notes ephemerally.
- `/modnote remove note_id:<reference>` removes a note from active staff views.
- A moderator may remove notes they authored. Removing another moderator's note requires Manage Server.
- Removal is a soft delete: the note text remains in the private record store, with deletion timestamp and actor metadata. Deleted notes are excluded from normal list results. This preserves accountability without exposing them to members.
- Notes are guild-scoped and never sent to the member or displayed in public channels.

## Moderation case search

`/moderation modlogs` (or `/modlogs` where registered separately) supports:
- Member filter.
- Moderator filter.
- Exact case reference.
- Action type.
- Case-reason text search.
- Page and page-size selection.

Results are newest first, server-scoped and ephemeral. A case timeline is an activity record, not proof that an action was correct; staff should retain appropriate evidence and follow server policy.

## Privacy and operational notes

- Moderator notes and case reasons may contain sensitive member information. Grant moderation permissions only to trusted staff.
- Do not put passwords, tokens, payment details, medical information or unrelated personal secrets in notes.
- Existing modmail remains private to the member and configured staff role; invite attribution continues to mark ambiguous joins as unknown rather than guessing.
- No punishment is automatically changed by viewing or removing a note, searching a case, or reviewing an appeal.
