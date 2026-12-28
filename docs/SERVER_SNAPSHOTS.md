# Server snapshots

VANTA can save up to five named snapshots per Discord server with `/snapshot`.

## Commands

- `/snapshot create name:<name>` captures the current server layout.
- `/snapshot list` lists saved snapshots.
- `/snapshot view name:<name>` displays snapshot metadata.
- `/snapshot delete name:<name>` deletes only the saved record.

## Captured data

Snapshots record normal (non-managed) role names, colours, display flags, permission bitfields and positions. They also record supported category, text, announcement, voice, stage, forum and media channel metadata, parent relationships, positions and channel permission overwrites.

Snapshots are scoped to the guild that created them. Each guild can keep up to five snapshots. Names are limited to 2–32 letters, numbers, hyphens and underscores.

## Safety and limitations

- Every command requires Manage Server.
- Creating, viewing or deleting a snapshot does not modify Discord roles, channels or permissions.
- Managed/integration roles and the @everyone role are not captured as ordinary roles.
- This stage is backup capture and inspection only. It does not restore or recreate server objects.
- Restore will be a separate preview-and-confirm workflow with permission and hierarchy checks; it must not blindly delete existing channels or roles.


## Restore preview

Use `/snapshot preview name:<snapshot>` to compare a saved snapshot with the current server. The preview lists missing and changed roles/channels, including permission-overwrite differences, and identifies extra current objects that would be preserved.

This command is strictly read-only. It does not create, edit, reorder or delete Discord objects. Cross-server snapshots are rejected. The current release intentionally stops at a diff preview; applying a restore will require a separate explicit-confirmation workflow with permission/hierarchy preflight and rollback handling.
