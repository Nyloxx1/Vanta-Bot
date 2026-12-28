# VANTA Architecture and Implementation Roadmap

**Status:** Proposed architecture  
**Target repository:** `Nyloxx1/Vanta-Bot`  
**Runtime baseline:** Node.js 22 LTS (target baseline for the SQLite implementation)  
**Application:** Discord.js v14, JavaScript ES modules  
**Product direction:** All-in-one Discord bot, command-first; no required website or dashboard

This document is the technical source of truth for VANTA's next development stages. It describes the intended architecture and delivery order; it does not claim that future systems are already implemented.

## 1. Architecture decisions

| Area | Decision |
|---|---|
| Persistence | SQLite for the first production database; PostgreSQL adapter later |
| Database access | Repository interfaces; feature modules must not issue raw SQL |
| Module model | Independently enabled and configured per guild |
| AI | Optional provider integration; disabled by default |
| Interaction surface | Discord slash commands, buttons, select menus and modals |
| Runtime | One bot process initially; design jobs and persistence for safe future horizontal scaling |
| Deployment | Continue supporting Wispbyte; persistent storage and backups are mandatory |
| Delivery | Small feature branches and draft PRs, merged only after checks and review |

### Core principles

1. **Guild isolation:** Every guild-owned record is scoped by `guild_id`; cross-guild reads and writes must be impossible by default.
2. **Module independence:** Disabling one module must not disable unrelated commands or event handlers.
3. **Service boundaries:** Commands validate input and call services. Services implement business rules. Repositories persist data.
4. **Safe defaults:** New modules start disabled where they can affect moderation, permissions, notifications, spending or external services.
5. **No silent destructive actions:** Bulk edits, restores, role changes, moderation escalations and automation workflows require previews, confirmations or explicit configured policies.
6. **Backward compatibility:** Existing JSON data is imported without deleting the original file. Database migrations are versioned and repeatable.
7. **Observable operation:** Errors, scheduled jobs, module state and important administrative actions are logged with useful context and without secrets.

## 2. Current repository baseline

The current `main` branch already contains the merged channel/server tools and self-role/automatic-emoji work (PRs #6 and #7). Existing systems include moderation commands and cases, automod, welcome/logging, channel and role utilities, temporary voice, self-role panels, leveling, economy, pets/collectibles, reminders, giveaways, birthdays, tickets, polls, suggestions and embed building.

The main architectural constraint is `src/lib/store.js`: it currently owns JSON-file persistence for settings, warnings, cases, economy, XP, reminders, giveaways and birthdays. `src/index.js` also contains command loading, event routing and recurring background work. These are useful foundations, but they should be separated before adding many more large systems.

The package currently targets Node.js 20+, uses Discord.js and dotenv, and has `npm run check` and `npm test`. The SQLite phase should explicitly move the runtime baseline to Node.js 22 LTS and verify that the Wispbyte runtime matches before deployment.

## 3. Target project structure

Move gradually; do not rename every existing file in one risky refactor.

```text
src/
  app/
    create-client.js
    load-modules.js
    interaction-router.js
    event-router.js
    lifecycle.js
  commands/                 # Discord command entry points, grouped by module over time
  events/                   # Thin Discord event adapters
  modules/
    moderation/
      manifest.js
      commands/
      events/
      services/
      repositories/
    security/
    server-management/
    community/
    progression/
    economy/
    gaming/
    automation/
    analytics/
    ai/
  core/
    config/
    permissions/
    errors/
    logger/
    events/
    scheduler/
    module-registry/
    validation/
  infrastructure/
    database/
      connection.js
      migrate.js
      migrations/
      repositories/
      sqlite/
      postgres/
    discord/
    providers/
  shared/
    embeds/
    components/
    time/
    ids/
scripts/
  check.js
  deploy-commands.js
  migrate-json-to-sqlite.js
  backup-database.js
tests/
  unit/
  integration/
  fixtures/
data/                       # Runtime data; never commit database or backups
docs/
  ARCHITECTURE_AND_ROADMAP.md
```

### Module manifest contract

Each module should expose a manifest with a stable identifier, version, default state, required Discord permissions/intents, commands, event subscriptions, settings schema and lifecycle hooks. The module registry validates manifests at startup.

Suggested shape (illustrative):

```js
export const manifest = {
  id: 'moderation',
  version: 1,
  defaultEnabled: true,
  requiredBotPermissions: ['ModerateMembers', 'ViewAuditLog'],
  commands: [],
  events: [],
  settingsSchema: {},
  async setup(context) {},
  async shutdown(context) {},
};
```

The loader should isolate module startup failures: report the failing module, disable that module for the process, and keep unrelated modules online. A module must not register duplicate command names or duplicate event subscriptions.

## 4. Module configuration model

Store a guild's module state separately from its module-specific settings.

- `guild_modules(guild_id, module_id, enabled, config_json, updated_at)`
- `guild_settings(guild_id, setting_key, value_json, updated_at)` only for genuinely shared settings.
- Validate settings against each module's schema when saving and when loading.
- Provide `/vanta modules`, `/vanta module enable`, `/vanta module disable` and `/vanta module config` (or a grouped equivalent).
- Show dependencies and missing bot permissions before enabling a module.
- Module disable should stop new event handling and scheduled jobs but preserve stored data.
- Re-enabling a module should resume from persisted state without duplicating jobs or panels.

Default policy:
- Safe utility/community modules may be enabled by default.
- Security actions, automod enforcement, automation workflows, AI, analytics retention and economy trading should require explicit configuration.
- Guild administrators can configure modules only with the appropriate Discord permissions.
- Module settings must never grant a Discord permission the bot itself does not have.

## 5. Database design: SQLite first, PostgreSQL later

### SQLite deployment

Use SQLite as the first relational database. Prefer a well-supported Node SQLite driver such as `better-sqlite3`, subject to a Node 22/Wispbyte compatibility check. Use one database connection per bot process, prepared statements, foreign keys, WAL mode, a busy timeout and explicit transactions for multi-row operations.

Suggested environment settings:

```env
DATABASE_CLIENT=sqlite
DATABASE_PATH=./data/vanta.sqlite
DATABASE_BACKUP_DIR=./data/backups
```

The database and backup directory must be on persistent host storage. Never store the database in an ephemeral deployment directory. Do not commit `.sqlite`, `.db`, backup files or credentials.

### Initial relational tables

| Table | Purpose |
|---|---|
| `schema_migrations` | Applied migration IDs and timestamps |
| `guild_modules` | Per-guild module enablement and configuration |
| `guild_settings` | Shared guild settings |
| `moderation_cases` | Warnings, timeouts, bans, notes, appeals and actor metadata |
| `member_profiles` | Profile preferences, titles and public display settings |
| `member_xp` | XP, level and progression state |
| `economy_accounts` | Currency balances and account state |
| `economy_ledger` | Immutable currency transaction history |
| `inventory_items` | Member-owned item quantities and metadata |
| `scheduled_jobs` | Durable reminders, giveaways, birthday notices and workflow jobs |
| `self_roles` | Approved self-assignable roles and panel references |
| `tickets` | Ticket lifecycle, opener, channel and status |
| `events` | Community and gaming event records |
| `event_participants` | RSVP and attendance state |
| `automation_workflows` | Workflow definitions, version and enabled state |
| `automation_runs` | Execution history, status and safe error details |
| `audit_events` | Important VANTA configuration and system actions |

Use integer Discord snowflakes stored as TEXT to avoid numeric precision loss. Add indexes for common filters, especially `(guild_id, user_id)`, `(guild_id, created_at)`, job due times and active workflow lookups. Add foreign keys where lifecycle rules are clear. Use UTC Unix milliseconds or ISO-8601 UTC consistently and document the chosen representation.

### Economy integrity

All balance-changing operations must run in a transaction and write an immutable ledger row. Transfers debit and credit both accounts atomically. Never trust a price, balance or reward amount supplied by a Discord interaction after the command has been validated; load authoritative values from the database. Add idempotency keys to prevent duplicate rewards when an interaction or job is retried.

### JSON migration

1. Stop the running bot and take a verified copy of `data/store.json`.
2. Create and migrate the SQLite schema.
3. Import each existing store section in a single transaction, preserving guild/user composite keys.
4. Record import counts and rejected records in a migration report.
5. Compare source and destination counts and selected balances/settings.
6. Start VANTA in read/write SQLite mode only after verification.
7. Keep the original JSON file untouched as a rollback source until the new deployment has been validated.
8. Make the importer safe to re-run by using migration markers and unique constraints; never duplicate balances or ledger entries.

### PostgreSQL path

Define repository interfaces first and keep SQL dialect-specific code inside infrastructure adapters. When PostgreSQL is introduced, add a PostgreSQL adapter and integration tests, then run a controlled export/import. Do not use SQLite-specific SQL in module services. PostgreSQL is a later scaling option, not a reason to build multi-instance complexity now.

## 6. Core runtime services

### Command and interaction routing

- Keep command files thin: parse options, validate permissions, call a service, format a response.
- Route buttons, select menus and modals through registered component handlers with namespaced, versioned custom IDs.
- Validate guild, user, message and workflow ownership on every component interaction.
- Defer long-running interactions before Discord's response deadline.
- Handle expired or stale component IDs with a useful ephemeral response.
- Deploy global commands deliberately; use the test guild ID for fast development iteration.

### Permission service

Centralise checks for Discord permissions, configured staff/member roles, role hierarchy and bot capability. Commands must check both the invoking member's permission and the bot's own permission. Never assume Administrator. Sensitive operations should log actor, guild, target, reason and outcome.

### Event bus

Discord event listeners should translate Discord payloads into internal domain events such as `member.joined`, `message.flagged`, `level.reached` and `event.started`. Modules subscribe through the registry. Event handlers should be idempotent where retries or duplicate gateway delivery could otherwise create repeated rewards or actions.

### Durable scheduler

Replace the in-memory-only interval logic with a database-backed scheduler:
- Persist job type, payload, due time, status, attempt count and last error.
- Claim jobs safely and mark completion only after successful processing.
- Retry transient failures with bounded exponential backoff.
- Use idempotency keys for rewards and announcements.
- Prevent overlapping scheduler runs.
- Support cancellation, pause/resume and administrator inspection.
- Keep job payloads versioned so future code can process old jobs safely.

For the initial single-instance deployment, SQLite transactions are enough to claim jobs. Add distributed locking only when multiple workers are actually introduced.

### Logging and health

Use structured logs with levels, timestamps, module IDs, guild IDs and correlation IDs. Redact tokens, API keys, interaction secrets and private message content. Add `/vanta status` and `/serverhealth` checks for database connectivity, module load state, scheduler health, Discord permissions and backup age.

## 7. Optional AI provider architecture

AI must be an optional module and never a dependency of core commands.

- Define a provider interface for text generation, moderation assistance and embeddings only when needed.
- Keep provider implementations in `src/infrastructure/providers/ai/`.
- Start with no provider configured and the AI module disabled.
- Configure provider choice and limits per guild; keep API credentials in environment secrets or a secure secret store, not in guild JSON or ordinary database rows.
- Add per-guild quotas, rate limits, timeouts, maximum input/output sizes and cost ceilings.
- Provide a deterministic fallback when AI is unavailable.
- Require human review for consequential moderation decisions. AI may flag or summarise; it must not independently ban, timeout or change permissions.
- Do not send private ticket content, deleted messages or member data to external providers unless the server explicitly opts in and the user-facing policy is clear.
- Keep AI logs minimal and avoid storing prompts/responses by default.

Potential AI features later: server FAQ assistant, staff knowledge search, ticket categorisation, message summarisation and configurable content triage.

## 8. Ordered implementation roadmap

Each stage should be a separate PR or a small set of tightly related PRs. Do not begin the next major stage until its exit criteria pass.

### Stage 0 — Baseline and safety

**Deliverables**
- Capture current command list, module behaviour, permissions and storage format.
- Add test fixtures representing a real existing `store.json`.
- Add database files and backup files to `.gitignore`.
- Add a test-guild workflow and document Wispbyte's persistent storage/runtime settings.
- Verify PR #6 and #7 features on a test Discord server before relying on them in production.

**Exit criteria:** Existing checks pass; the original JSON data is backed up; deployment rollback steps are written down.

### Stage 1 — Core architecture and database

**Deliverables**
- Raise Node engine to the selected Node 22 LTS baseline after confirming host support.
- Add SQLite driver and connection lifecycle.
- Add schema migration runner and initial schema.
- Add repository interfaces and SQLite implementations.
- Add JSON-to-SQLite importer and verification report.
- Move warnings, cases, guild settings, XP, economy, reminders, giveaways and birthdays behind repositories.
- Keep temporary compatibility wrappers where that reduces risk, then remove the JSON store from runtime after validation.
- Add backup and restore scripts with integrity checks.

**Exit criteria:** All existing commands work using SQLite; migration preserves existing data; restart does not lose state; backup restore is tested; unit and integration tests pass.

### Stage 2 — Module registry and configuration

**Deliverables**
- Add module manifests, registry, dependency checks and lifecycle hooks.
- Move command/event registration through the registry without changing user-facing command behaviour.
- Add per-guild module settings and validation.
- Add module status/enable/disable/configuration commands.
- Add permission and capability preflight checks.

**Exit criteria:** A module can be disabled for one guild without affecting another guild or other modules; disabled modules register no commands/events/jobs where appropriate; stored data is retained.

### Stage 3 — Server management

**Deliverables**
- Harden current channels, templates, self-roles and temporary voice systems.
- Add role/channel snapshot and safe restore preview.
- Add onboarding flows and verification configuration.
- Add bulk operations with previews, confirmations and audit records.
- Add reusable server templates with dry-run previews.

**Exit criteria:** Permission and hierarchy tests cover success/failure cases; restore never deletes or overwrites without explicit confirmation; module settings are isolated per guild.

### Stage 4 — Moderation and security

**Deliverables**
- Expand moderation cases with notes, evidence references, appeals and searchable history.
- Add configurable escalation policies and moderator audit statistics.
- Add anti-phishing, anti-spam, mention-spam and raid signals.
- Add security alerts for role/permission changes, webhook changes and bot additions where Discord exposes the events.
- Add a threat monitor with alert-only defaults and explicit opt-in for enforcement policies.
- Implemented in this slice: configurable alert-only monitoring for role creation/deletion/updates, webhook creation/updates/deletion and bot additions. Alerts use the configured log channel, suppress mention notifications and apply per-actor/action cooldowns.

**Exit criteria:** False-positive handling and bypass roles are tested; no automatic high-impact punishment is enabled by default; every action is auditable.

### Stage 5 — Progression and economy

**Deliverables**
- Member profiles, achievements, titles and badges.
- Implemented in this slice: guild-scoped member profiles with editable bio, favourite game, platform and display title; public/private visibility; level milestone badges derived from existing XP.
- Daily/weekly quests and seasonal progression.
- Item rarity, crafting, trading and marketplace.
- Economy ledger, atomic transfers, anti-duplication and admin adjustment audit.
- Implemented in this slice: a capped, guild-scoped V-Coins ledger for rewards, purchases, balance adjustments and both sides of transfers, plus a private `/economy history` view. The existing SQLite app-state write transaction persists balances and ledger entries together.\n- Implemented in this slice: `/quests` displays three daily and three weekly goals, tracks accepted member messages and successful daily/work claims, and provides a private claim button. Quest progress is guild/member/period scoped, resets on UTC day/Monday boundaries, and completed rewards are paid once with ledger entries.
- Leaderboards with pagination and privacy settings.

**Exit criteria:** Concurrent transaction tests prove no currency duplication or negative balance; rewards are idempotent; members can inspect transaction history.

### Stage 6 — Gaming

**Deliverables**
- LFG listings with game, platform, region, rank, slots and expiry.
- Temporary party channels and cleanup.
- Teams, scrims, tournaments, brackets and match reporting.
- Optional game-stat provider adapters where public APIs and terms allow.

**Exit criteria:** Listings expire correctly; only authorised users can edit/close them; tournament state transitions are validated and persisted.

### Stage 7 — Community and events

**Deliverables**
- Events, RSVP limits, waitlists, reminders and attendance.
- Suggestions with review states and moderator actions.
- Improved polls, giveaways and ticket lifecycle.
- Member milestones and configurable community challenges.

**Exit criteria:** All scheduled actions survive restarts; RSVP limits cannot be exceeded by concurrent clicks; user controls and privacy are documented.

### Stage 8 — Automation engine

**Deliverables**
- Versioned workflow definitions with triggers, conditions and actions.
- Allowlisted trigger/action registry; no arbitrary code execution.
- Dry-run/test mode, approval gates and execution history.
- Durable scheduled and delayed actions.
- Rate limits, loop detection, maximum actions per run and per-guild quotas.
- Pause/disable switch and safe failure behaviour.

**Exit criteria:** Workflow tests cover duplicate events, retries, loops, permission loss and partial failure; risky actions require configured safeguards; every run is traceable.

### Stage 9 — Analytics and advanced integrations

**Implemented in this slice**
- Opt-in, guild-scoped daily aggregates for non-bot member messages and member joins. Message content, channel IDs and member identities are not stored in analytics.
- `/analytics overview` reports 7/30-day aggregates; `/analytics retention` configures 7–90 day retention (30-day default); `/analytics purge` deletes expired records after explicit confirmation.
- A daily background cleanup enforces each guild's retention setting. Analytics is disabled by default and can be enabled per guild through `/modules`.
- `/analytics health` provides a configuration health score based on key bot permissions and existing server-configuration warnings.
- No external provider or AI service is contacted. See `docs/ANALYTICS.md`.

**Remaining Stage 9 work**
- Add optional external integration adapters only when a concrete provider/use case is selected.
- Add optional AI provider interfaces, quotas and human-review flow only after a provider is explicitly configured.

**Exit criteria for this slice:** Aggregates are guild-scoped; collection is opt-in; retention is configurable and automatically enforced; manual purge requires confirmation; tests cover retention bounds and health-score behaviour.

## 9. Testing and quality gates

Every PR must pass:
- `npm run check`
- `npm test`
- Database migration tests from an empty database and from a fixture JSON store.
- Repository tests for guild isolation and invalid input.
- Permission/hierarchy tests for every command that changes Discord state.
- Interaction tests for buttons, menus, modals, stale IDs and duplicate clicks.
- Scheduler tests for restart recovery, retries and idempotency.
- Security checks for secret leakage and untrusted user input.

Add integration tests with a temporary SQLite database. Keep live Discord testing as a separate manual release checklist; CI passing does not prove Discord permissions, gateway intents or Wispbyte persistence are configured correctly.

## 10. Release and deployment workflow

1. Create a focused feature branch from `main`.
2. Implement one bounded change and add tests/documentation.
3. Open a draft PR with scope, migration notes, risk and manual test steps.
4. Wait for `npm run check` and `npm test` to pass.
5. Review the diff and migration/rollback plan.
6. Test on a private Discord test server.
7. Mark ready and merge only after review.
8. Confirm Wispbyte deploys the intended `main` commit and has persistent storage.
9. Back up the database before migrations or releases that change schema.
10. Deploy, run command registration when slash-command definitions change, restart and inspect logs.
11. Test critical commands in Discord and retain the previous known-good deployment/database backup until verified.

Never put the Discord token, AI provider key or database backup in GitHub. Use host environment variables for secrets. Do not make a website/dashboard a dependency of the bot.

## 11. First implementation batch

The first code batch should be deliberately narrow:

1. Add this architecture document.
2. Add database/backup paths to `.gitignore` and a persistent-storage deployment note.
3. Add a SQLite connection module and migration runner.
4. Add the first schema migration for `schema_migrations`, `guild_modules` and `guild_settings`.
5. Add tests for fresh database creation, migration repeatability and guild isolation.
6. Add the JSON importer only after the schema and repository contracts are reviewed.

Do not convert every command to SQL in one PR. Move one data domain at a time, starting with guild settings and moderation records, then XP/economy, then scheduled jobs. Keep the bot deployable after every merged stage.

---

## Definition of done for VANTA 2.x

VANTA 2.x is ready when:
- Existing functionality is backed by SQLite and survives restarts.
- Guild data is isolated and migrations/backups are tested.
- Modules can be independently enabled, configured and disabled.
- Commands, event handlers and jobs are registered through shared core services.
- Economy operations are transactional and auditable.
- Scheduled work is durable and idempotent.
- Security actions are permission-checked and logged.
- AI remains optional, quota-limited and off by default.
- The bot runs without a website and can be deployed/recovered using documented Wispbyte steps.


## 12. VANTA expansion suite — requested feature scope

This section records the complete expansion requested for VANTA. It is an implementation scope, not a claim that these features already exist. Deliver the work as small, independently testable PRs. Existing commands and the current local-development workflow must remain usable between stages.

### 12.1 Moderation and security

| Feature | Behaviour and safety requirements |
|---|---|
| Modmail | Private user-to-staff conversations using threads or private ticket channels; staff replies are relayed safely; close/reopen, transcript controls and audit trail. |
| Alt-account signals | Flag recently created accounts and configurable risk signals; alert staff by default; never automatically punish based on account age alone. |
| Anti-nuke | Monitor supported audit-log events for destructive channel, role, webhook and ban bursts; alert-only by default; optional, narrowly scoped response policies with owner/staff exemptions and audit logs. |
| Mass-mention protection | Detect configurable mention/everyone/here abuse, apply cooldowns or configured moderation actions, and respect bypass roles/channels. |
| Moderator notes | Private, timestamped, author-attributed notes attached to a member and guild; searchable by authorised staff; never shown to the noted member by default. |
| Full punishment history | Searchable chronological case timeline including actor, reason, evidence reference, duration, status and appeal outcome. |
| Security alerts | Extend monitoring to permission/role changes, webhook changes, bot additions and suspicious join/message bursts where Discord exposes reliable events. |

### 12.2 Community

| Feature | Behaviour and safety requirements |
|---|---|
| Member applications | Configurable application forms, private staff review, approve/deny/request-more-info states and optional role assignment after hierarchy checks. |
| Social feed | Opt-in member posts in a configured channel with report, delete and moderation controls. |
| Anonymous confessions | Submissions go to a review queue before publication; protect submitter identity from public output while retaining a restricted abuse/audit trail. |
| Starboard | Configurable reaction threshold, source-channel exclusions, one canonical starboard entry per message and update/removal handling. |
| Invite tracking | Track invite-use deltas and vanity invite where supported; show inviter attribution with uncertainty clearly marked; never claim perfect attribution when Discord data is ambiguous. |
| Member milestones | Configurable join anniversaries, activity milestones and server-specific celebrations with opt-out controls. |

### 12.3 Gaming

| Feature | Behaviour and safety requirements |
|---|---|
| Game statistics | Optional adapters for supported games and public APIs; provider terms, rate limits and account ownership must be respected. |
| Advanced LFG | Extend existing interactive LFG with platform, region, rank, tags, expiry, recurring sessions, party channels and host controls. |
| Teams | Persistent server teams with owners, members, roster limits, join requests and role/channel integration. |
| Scrims and tournaments | Registration, seeding, bracket generation, match scheduling, result reporting, dispute state and staff override audit. |
| Gaming profiles | Member-selected games, platform IDs/usernames, ranks and privacy controls. |
| Game roles | Self-selectable game roles and optional verified role mappings; never grant arbitrary roles from untrusted provider data. |

### 12.4 Server management and administration

| Feature | Behaviour and safety requirements |
|---|---|
| Reaction-role panels | Persistent button/select panels with role allowlists, hierarchy validation and panel repair after restart. |
| Auto-cleanup | Configurable retention for bot messages and selected channel content; dry-run preview; never bulk-delete member content by default. |
| Scheduled messages | One-off and recurring messages with timezone-aware scheduling, preview, edit, pause, resume and cancellation. |
| Channel activity analytics | Privacy-aware aggregate counts and active/inactive summaries; no invasive message-content surveillance. |
| Snapshot restore | Expand existing snapshots with a diff/preview, confirmation, permission and role-hierarchy checks, rollback notes and rate-limited execution. |
| Server templates | Reusable channel/role layouts with dry-run preview and explicit confirmation before applying changes. |
| Custom command builder | Admin-created response, embed and allowlisted action commands; variables and cooldowns; no arbitrary JavaScript, shell commands or eval. |

### 12.5 Progression and personalisation

| Feature | Behaviour and safety requirements |
|---|---|
| Member profiles | Optional profile bio, favourite games, platform, achievements and selected display preferences with privacy controls. |
| Achievements and badges | Server-scoped achievement definitions, unlock criteria and idempotent awards. |
| Reputation | Member-to-member endorsements with cooldowns, abuse limits and opt-out/moderation controls. Implemented: /reputation give, view, leaderboard and privacy; one endorsement per giver every 24 hours, the same giver/recipient pair every 30 days, server-scoped storage, private leaderboard opt-out and profile score display. |
| Quests and challenges | Daily/weekly goals, seasonal progression and rewards with durable jobs and duplicate-reward protection. |

### 12.6 Optional AI

- Server FAQ assistant using only administrator-approved knowledge sources.
- Staff knowledge search and ticket categorisation/summaries.
- Configurable message triage that only flags content for human review.
- Provider adapters, per-guild opt-in, quotas, rate limits, cost ceilings and timeouts.
- No AI-driven bans, timeouts, role changes or permission changes.
- AI disabled by default; do not send private tickets or member data to an external provider without explicit server configuration.

### 12.7 Command-first VANTA control system (no website)

The control system is a first-class product feature, not a web dashboard. Administrators should be able to manage VANTA entirely inside Discord.

**Control surfaces**
- A /vanta command group for overview, status, setup, modules, settings, diagnostics and guided configuration.
- Interactive setup wizard using ephemeral messages, buttons, select menus and modals.
- Per-module configuration pages with current values, validation, reset-to-default and save/cancel.
- Channel and role pickers rather than requiring raw IDs wherever Discord supports them.
- Permission-aware previews that show missing bot permissions and role-hierarchy problems before saving.
- A configuration summary and change history with actor, timestamp, old/new values (redacting secrets) and affected module.
- /vanta diagnose to inspect module state, configured channels, required intents/permissions, scheduler and database health.
- /vanta export and /vanta import for validated, secret-free configuration backups; imports require preview and confirmation.
- /vanta help and contextual help generated from registered module schemas.

**Control-system rules**
1. Every setting is guild-scoped unless explicitly documented as process-wide.
2. Every module exposes a schema, defaults, validation and help text; do not build a separate hard-coded settings UI for each feature.
3. Config writes are validated, audited and atomic. Failed validation must not partially save.
4. Only authorised administrators/staff may change settings; command permission rules and Discord permissions both apply.
5. Sensitive values are never exposed in configuration views or exports.
6. A module can be enabled, disabled, configured and diagnosed independently; disabling preserves data and stops that module's listeners/jobs.
7. Provide safe defaults and guided setup, but never silently enable destructive security actions or external AI processing.

### 12.8 Delivery sequence for the expansion suite

1. **Control-plane foundation:** typed module settings schemas, reusable config repository/service, audit history, permission checks, /vanta overview and interactive config components. This is the prerequisite for making the growing feature set manageable.
2. **Staff safety:** modmail, moderator notes, punishment timeline, invite tracking and security alert improvements.
3. **Community engagement:** applications, starboard, confessions review queue, milestones and social feed.
4. **Gaming expansion:** richer LFG, gaming profiles, teams, scrims and tournament brackets; add game-stat adapters only where supported.
5. **Server operations:** reaction-role panels, scheduled messages, cleanup previews, activity aggregates, templates and safe snapshot restore.
6. **Progression:** profiles, achievements, reputation, quests and seasonal challenges.
7. **Automation and AI:** allowlisted workflow engine and optional AI integrations after permissions, quotas, audit and privacy controls are in place.

Each item must have its own tests, documentation, module manifest/config schema, permission checks and manual Discord test steps. Related small features may share a PR, but do not combine the entire suite into one unreviewable change. Existing LFG channel posts and interactive buttons remain part of the gaming baseline. No stage authorises deployment; development remains local until the user explicitly says the project is ready.


## Stage 3 — Community engagement (in progress)

- `/application setup` configures a private review channel, staff role and optional approval role. Members use `/application apply`; staff can review with buttons or `/application review` and `/application decide`.
- `/confession setup` configures a private review queue and a separate public channel. `/confession submit` stores the submitter identity for authorised staff only; the public post contains no submitter identity and is published only after staff approval.
- Application and confession records are persisted in the existing SQLite-backed store and scoped to their guild. Review actions are restricted to the configured staff role or Manage Server.
- Remaining Stage 3 work: starboard, opt-in social feed, invite attribution, member milestones and community challenges; add full restart/recovery and privacy tests before closing the stage.


## Stage 5 — Progression and personalisation (in progress)

- Member profiles support editable bios, favourite games, platform, in-game usernames/player IDs, main rank, titles and public/private visibility.
- Profile achievements unlock at configured level milestones and are shown on public profiles.
- /quests provides daily and weekly challenges, tracks message/daily/work activity, and awards V-Coins once per completed quest through the economy ledger.
- Reputation is available through /reputation give, view, leaderboard and privacy. Members can recognise one other member every 24 hours; the same giver/recipient pair is limited to once every 30 days. Reputation is server-scoped, private scores are excluded from public leaderboards, and profile cards show public reputation.
- Implemented in this slice: seasonal progression with separate seasonal XP, Bronze/Silver/Gold V-Coins milestones, and staff-only reputation review/removal with an audit record. Additional achievements now cover message activity, gaming groups, quest claims, reputation received and seasonal XP, with `/achievements` showing progress.


## Stage 6 — Gaming expansion (implemented in this slice)

- LFG listings support platform, region, rank, tags and automatic expiry; listings publish in a configured channel with join/leave/close buttons and host DM notifications.
- `/profile edit` includes gaming details: favourite game, platform, in-game username/player ID and main rank, alongside public/private profile controls.
- `/teams` supports team creation, browsing, roster viewing, joining, leaving, owner-only member removal and owner-only disbanding. A member can belong to one active team per server.
- `/tournament` supports 4/8/16-player registration, automatic single-elimination brackets, withdrawals before start, match reporting and opponent confirmation before a winner advances, plus host/staff cancellation.
- Team, tournament and LFG data are persisted in the existing SQLite-backed state and scoped to each guild.

## Stage 7 — Community events (implemented in this slice)

- `/event create` publishes an event post with Discord timestamp formatting and RSVP/leave buttons.
- Events support unlimited or capped attendance; once full, new RSVPs enter a waitlist and are promoted in order when a confirmed attendee leaves.
- Event hosts and staff can cancel events. Members with Manage Events or Manage Server can record attendance for registered attendees.
- Optional reminders are persisted and delivered by the background scheduler; scheduled events automatically transition to completed when their start time arrives.
- Event records, RSVP lists, waitlists, reminders and attendance are persisted in the SQLite-backed app state and isolated by guild. No deployment is performed.


## Expansion sequence 1 — Control-plane foundation (Stage 10, first slice)

- Expanded the shared module settings schema with explicit defaults, setting types, validation bounds and paths.
- Added `/vanta panel`, an ephemeral Discord-native module/settings picker with modals for boolean/integer settings and native channel/role pickers.
- Added reset-to-default controls; reset and edits are saved through the existing audited settings service.
- Added `/vanta setup` as a read-only guided checklist and `/vanta help` for contextual command guidance.
- Channel configuration checks the selected channel and VANTA's View Channel/Send Messages permissions. Role configuration rejects managed/everyone roles and roles at or above VANTA's highest role.
- Added tests for schema defaults, nested paths, and boolean/integer/channel/role validation. See `docs/CONTROL_PLANE.md`.

Remaining control-plane work: secret-free configuration export/import with preview and confirmation, a complete reusable settings schema for every module, richer scheduler diagnostics, and a full interactive setup wizard. No external dashboard is introduced and no deployment is authorised.


## Stage 11 — Community invite attribution

- Added guild-scoped invite tracking with persisted inviter totals and idempotent member-join records.
- Added `/invites setup`, `disable`, `sync`, `leaderboard` and `user`.
- Seeded invite-use snapshots at startup and on explicit sync; member joins compare invite counters.
- Attribution is recorded only when exactly one invite counter increased. Concurrent/ambiguous, vanity, missing or otherwise unobservable uses are recorded as unknown rather than incorrectly credited.
- Requires the Guild Invites gateway intent and Manage Server for invite reads. Configured log channel permissions are validated.
- Added helper and store persistence tests plus `docs/INVITE_TRACKING.md`.


## Stage 14 — Portable configuration backups

- Added `/vanta export` to download a versioned JSON backup of registered portable settings.
- Added `/vanta import file:<attachment>` with strict schema validation, a read-only diff, administrator-bound confirmation and five-minute expiry.
- Imports apply in one store save and append per-setting audit entries; cross-field XP bounds are checked before writing.
- Discord channel/role IDs and all member, economy, moderation, automation-run and server-content data are excluded from the portable configuration format.
- Added deterministic tests for backup contents, schema/version validation, unsafe values and cross-setting constraints.


## Stage 15 — Complete the Discord-native control centre (first slice)

- Replaced the read-only `/vanta setup` checklist with an interactive, progress-tracked wizard.
- Added Discord-native channel and role pickers for welcome/log destinations, verification, autorole, suggestions, birthdays, application review, community staff, approved-member roles and confession review/publication.
- Every selected value is validated through the shared settings service; text destinations require VANTA View Channel and Send Messages, and role selections must be assignable below VANTA's highest role.
- Added missing shared-schema entries for threat-monitor alert categories and the verification/application/confession settings already consumed by the bot.
- Expanded `/vanta diagnose` with SQLite quick-check integrity, setup completion and settings-schema coverage alongside gateway, module and basic permission checks.
- Added unit tests for setup checklist behaviour and the expanded settings schema. See `docs/CONTROL_PLANE.md`.

Remaining Stage 15 work: complete schemas for every configurable module, add durable scheduler health/next-run diagnostics, and expand the wizard with safe previews for optional module setup. No Wispbyte deployment is authorised.


## Stage 16 — Staff safety and moderation records (first slice)

- Added permission-aware private moderator note removal. Authors may remove their own notes; removing another staff member's note requires Manage Server.
- Note removal is a soft delete with actor and timestamp metadata. Deleted notes disappear from normal staff views while the record remains available in the private store for accountability.
- Expanded moderation case search with moderator and reason-text filters, plus bounded pagination. Results remain guild-scoped, ephemeral and newest-first.
- Added pure helper tests for note authorization, soft-delete metadata and composable case filters.
- Documented staff record privacy and operational guidance in `docs/STAFF_SAFETY.md`.

Remaining Stage 16 work: add a richer appeal-to-case review workflow, modmail operational recovery/retention controls, and additional security alert triage. No deployment is authorised.


## Stage 17 — Community engagement (first slice)

- Added configurable member join-anniversary announcements through `/milestones setup`, `/milestones status` and `/milestones disable`.
- Join dates and announced membership years are persisted in the SQLite-backed store, scoped by guild and member. Announcements are marked only after Discord confirms the post was sent, preventing duplicate announcements after restarts.
- Member records are cleared when members leave; a new join resets anniversary claims. February 29 anniversaries are celebrated on February 28 in non-leap years.
- Existing members are not backfilled automatically; tracking begins when the feature is enabled and members join/rejoin.
- Added tests for guild isolation, duplicate prevention, rejoining and leap-day handling. See `docs/MEMBER_MILESTONES.md`.
- Remaining Stage 17 work: social feed, richer starboard controls and community challenges. Invite attribution and application/confession review already exist in earlier slices.


## Stage 17 — Community engagement (social feed slice)

- Added a Discord-native social feed configured with `/social setup`, `/social disable` and member `/social post`.
- Posts include a private report button. Reports are deduplicated per reporter/post and forwarded to the configured staff log channel; VANTA does not auto-punish based on reports.
- Staff can remove posts with `/social remove`. Removal is recorded in persistent guild-scoped state.
- Added tests for guild isolation, self-report rejection, duplicate reports and moderation removal. See `docs/SOCIAL_FEED.md`.


## Stage 17 — Community engagement (starboard controls)

- Added `/starboard exclude`, `/starboard include` and `/starboard status`.
- Exclusions are guild-scoped; when a message becomes excluded, VANTA removes its existing starboard entry and stops tracking it.
- Added tests for exclusion settings isolation and updates.


## Stage 18 — Gaming expansion (team scrims slice)

- Added scheduled team-versus-team scrims. Only active team captains can create or accept challenges.
- Added open/scheduled/completed/cancelled lifecycle, BO1/BO3/BO5 formats and timezone-aware start times.
- Match results require the reporting captain and confirmation from the opposing captain; unconfirmed reports never complete a scrim.
- Teams are prevented from accepting multiple active scrims simultaneously. Data is guild-scoped and persistent.
- Added tests for ownership, acceptance, opponent confirmation and guild isolation. See `docs/SCRIMS.md`.


## Stage 19 — Server operations (custom command builder slice)

- Added `/customcommand create/list/delete` and text-only `!name` execution.
- Supports only `{user}`, `{username}`, `{server}`, `{channel}` and `{member_count}` placeholders.
- Enforces 25 commands per guild, 1,800-character responses, Manage Server configuration permissions and suppressed mentions.
- Arbitrary code execution, shell commands, role changes and eval are not supported. Added tests and `docs/CUSTOM_COMMANDS.md`.


## Stage 20 — Progression and personalisation (player marketplace slice)

- Added `/market create/browse/buy/cancel` for member-to-member item sales.
- Listings escrow items immediately. Purchases transfer V-Coins and items in one persisted state write and create paired economy ledger entries.
- Sellers can cancel and recover escrowed items; buyers cannot purchase their own listings and listings can only sell once.
- Added tests for escrow, duplicate purchases, ownership checks and cancellation. See `docs/MARKETPLACE.md`.


## Stage 21 — Automation engine (approved role action slice)

- Expanded the allowlisted workflow actions with `assign_role`, restricted to the `member_join` trigger.
- Role selection is explicit; @everyone, managed roles, roles at/above VANTA's highest role and missing Manage Roles permission are rejected at setup, approval and execution.
- Workflows remain paused until a Manage Server administrator explicitly enables them. Execution is guild-scoped and recorded in the existing automation run history.
- Added validation tests and operational documentation. No arbitrary code or shell execution is supported.


## Stage 22 — Optional AI FAQ assistant (first slice)

- Added an optional OpenAI Responses API provider adapter and Discord-native `/ai` commands for enable/disable, approved FAQ knowledge and ephemeral member questions.
- AI module and per-guild assistant are disabled by default. API credentials/model are environment configuration only.
- Only administrator-approved knowledge and the explicit member question are sent; private tickets, message history, profiles and moderation records are never included.
- Enforced 20 requests per guild/day, 5 per member/day, 5,000-character knowledge, 500-character question and 350 output-token bounds.
- Added provider, quota and privacy documentation/tests. No API key or provider secret was added to GitHub.


## Stage 23 — Reliability and production readiness (database recovery slice)

- Added `npm run db:verify` to validate SQLite integrity, foreign keys, required tables, migrations and the persisted application state.
- Added `npm run db:restore -- <backup>` with source validation, a verified pre-restore safety backup, temporary-file verification and post-restore validation.
- Hardened the backup script so it refuses to create a new backup from a missing database and verifies the full VANTA database structure.
- Expanded `/serverhealth` with SQLite quick-check and latest local backup age.
- Added `docs/PRODUCTION_READINESS.md` and restore/verification instructions. This is a release gate only; no production deployment was performed.
