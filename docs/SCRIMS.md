# Team scrims

Team captains can create scheduled challenges with `/scrim create`. The creator must own an active VANTA team. Other team captains accept open challenges with `/scrim accept`. Use `/scrim list` and `/scrim view` to browse.

After a match, either captain submits `/scrim report id:<id> winner_team:<team-id>`. The opposing captain must confirm with `/scrim confirm id:<id>` before the result is final. The host captain can cancel an open/scheduled scrim; staff with Manage Messages or Manage Server can also cancel.

- Times must be future ISO-8601 values with a timezone, no more than 180 days ahead.
- Formats: BO1, BO3 or BO5.
- Teams cannot accept their own challenge or have multiple active scrims at once.
- Scrims are guild-scoped and persist in the SQLite-backed store.
- Result confirmation requires the other team's captain; VANTA never treats an unconfirmed report as final.
