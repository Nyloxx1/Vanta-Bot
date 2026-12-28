# Relative time inputs

Scheduling commands accept a duration from the moment the command is run instead of requiring an ISO-8601 date/time string. Choose an amount and a unit: **minutes**, **hours**, or **days**.

## Examples

- `/event create`: `starts_in: 2`, `starts_unit: hours` starts the event in two hours.
- `/scrim create`: `starts_in: 3`, `starts_unit: days` schedules the scrim three days from now.
- `/automation create` with the scheduled trigger: `run_in: 30`, `run_unit: minutes`.
- `/automation use-template` for a scheduled template: use the same `run_in` and `run_unit` options.
- `/season setup`: `starts_in` and `starts_unit` set when the season begins; `duration` and `duration_unit` set how long it lasts.

## Limits

- Events and scrims: up to 180 days from now.
- Scheduled automations: up to 365 days from now.
- Seasons: start within 365 days; season duration up to 365 days.

Existing reminder and giveaway commands already use minute-based durations, so their inputs remain unchanged.

The bot converts these relative durations to timestamps internally. Discord displays scheduled dates in each member's local timezone.
