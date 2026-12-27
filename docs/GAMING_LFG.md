# Gaming LFG

VANTA's gaming module provides server-scoped Looking For Group listings.

## Commands
- /lfg create game:<game> title:<activity> slots:<2-20> [details:<platform/region/rank>]
- /lfg list
- /lfg join id:<LFG-ID>
- /lfg leave id:<LFG-ID>
- /lfg close id:<LFG-ID>

The host counts as one slot. Each member can join a listing once. A host can have up to three open listings. If the host leaves, the listing closes automatically. Listings are scoped to the server and stored in the persistent bot database.

This is the first gaming feature; team rosters, tournaments, scrims and scheduled events are separate roadmap work.
