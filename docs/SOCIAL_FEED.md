# Community social feed

Administrators configure a text channel with `/social setup channel:#community-feed`. Members can publish with `/social post content:...`; each post includes a report button. Staff can remove a post with `/social remove post_id:...`. Use `/social disable` to stop new posts.

- Feed configuration is guild-scoped and requires Manage Server.
- Posts are limited to 1,500 characters and bot mentions are suppressed.
- Reports are private, guild-scoped and deduplicated per reporter/post.
- Staff removal requires Manage Messages or Manage Server and retains a moderation record.
- The bot stores post text and report metadata in its existing persistent SQLite-backed state.
- VANTA does not automatically delete or punish a member for receiving reports; staff review is required.
