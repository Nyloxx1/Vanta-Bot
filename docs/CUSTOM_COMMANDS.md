# Custom commands

Server administrators create commands with `/customcommand create name:hello response:...`. Members invoke them by sending `!hello`. Use `/customcommand list` and `/customcommand delete` to manage them.

Supported placeholders: `{user}`, `{username}`, `{server}`, `{channel}`, `{member_count}`.

- Manage Server is required to create, list or delete custom commands.
- Up to 25 commands per guild; names are 2–24 characters and start with a letter.
- Responses are text-only and limited to 1,800 characters.
- @everyone and @here are rejected; all outgoing mentions are suppressed.
- No arbitrary JavaScript, shell commands, URLs, role changes or `eval` are supported.
- Custom commands are guild-scoped and stored in the persistent VANTA store.
