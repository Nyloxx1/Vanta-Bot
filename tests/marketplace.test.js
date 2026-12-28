import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

test('marketplace uses escrow and transfers items and V-Coins exactly once', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-market-'));
  const script = `
    import { loadStore, addItem, changeCoins, createMarketplaceListing, buyMarketplaceListing, cancelMarketplaceListing, getMarketplaceListings, getAccount } from './src/lib/store.js';
    await loadStore();
    await addItem('guild-a', 'seller', 'void_crystal', 4);
    await changeCoins('guild-a', 'buyer', 500);
    const listing = await createMarketplaceListing({ guildId:'guild-a', sellerId:'seller', itemId:'void_crystal', quantity:2, price:250 });
    const afterEscrow = getAccount('guild-a', 'seller').inventory.void_crystal;
    const own = await buyMarketplaceListing('guild-a', listing.listing.id, 'seller');
    const purchase = await buyMarketplaceListing('guild-a', listing.listing.id, 'buyer');
    const duplicate = await buyMarketplaceListing('guild-a', listing.listing.id, 'buyer-2');
    const balances = { seller:getAccount('guild-a','seller').coins, buyer:getAccount('guild-a','buyer').coins };
    const buyerItems = getAccount('guild-a','buyer').inventory.void_crystal;
    process.stdout.write(JSON.stringify({ listing, afterEscrow, own, purchase, duplicate, balances, buyerItems, active:getMarketplaceListings('guild-a').length }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.afterEscrow, 2);
    assert.equal(out.own.error, 'own-listing');
    assert.equal(out.purchase.buyerBalance, 350);
    assert.equal(out.balances.seller, 350);
    assert.equal(out.buyerItems, 2);
    assert.equal(out.duplicate.error, 'not-available');
    assert.equal(out.active, 0);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('cancelling a marketplace listing returns escrowed items to the seller', () => {
  const directory = mkdtempSync(join(tmpdir(), 'vanta-market-cancel-'));
  const script = `
    import { loadStore, addItem, createMarketplaceListing, cancelMarketplaceListing, getAccount } from './src/lib/store.js';
    await loadStore();
    await addItem('guild-a', 'seller', 'neon_token', 3);
    const listing = await createMarketplaceListing({ guildId:'guild-a', sellerId:'seller', itemId:'neon_token', quantity:2, price:100 });
    const wrong = await cancelMarketplaceListing('guild-a', listing.listing.id, 'other');
    const cancelled = await cancelMarketplaceListing('guild-a', listing.listing.id, 'seller');
    process.stdout.write(JSON.stringify({ wrong, cancelled, inventory:getAccount('guild-a','seller').inventory.neon_token }));
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: process.cwd(), encoding: 'utf8',
    env: { ...process.env, DATABASE_PATH: join(directory, 'test.sqlite'), LEGACY_STORE_PATH: join(directory, 'missing-store.json') },
  });
  try {
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.equal(out.wrong.error, 'not-owner');
    assert.equal(out.cancelled.quantity, 3);
    assert.equal(out.inventory, 3);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
