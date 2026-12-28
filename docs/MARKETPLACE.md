# VANTA Marketplace

Members can list items they already own with `/market create`, browse with `/market browse`, purchase with `/market buy` and cancel their own listings with `/market cancel`.

- Listed items move into escrow immediately; sellers cannot spend or list them twice.
- Purchases atomically transfer V-Coins and items, and write ledger entries for both buyer and seller.
- A listing can be purchased only once. Sellers cannot buy their own listing.
- Cancelling an active listing returns escrowed items to its seller.
- Listings and inventory are guild-scoped and persist in the SQLite-backed store.
- Item IDs must belong to the existing VANTA shop catalogue.
