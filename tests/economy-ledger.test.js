import test from 'node:test';
import assert from 'node:assert/strict';
import { createLedgerEntry, getLedgerHistory } from '../src/lib/economy-ledger.js';

const base = { guildId: 'guild-a', userId: 'user-a', type: 'daily', amount: 250, balance: 350, transactionId: 'tx-1', description: 'Daily reward' };

test('ledger entries validate and retain an auditable transaction snapshot', () => {
  const entry = createLedgerEntry(base);
  assert.equal(entry.guildId, 'guild-a');
  assert.equal(entry.userId, 'user-a');
  assert.equal(entry.amount, 250);
  assert.equal(entry.balance, 350);
  assert.equal(entry.transactionId, 'tx-1');
  assert.ok(entry.createdAt);
});

test('ledger rejects invalid amounts, balances and transaction types', () => {
  assert.throws(() => createLedgerEntry({ ...base, amount: 0 }), /valid non-negative integers/);
  assert.throws(() => createLedgerEntry({ ...base, balance: -1 }), /valid non-negative integers/);
  assert.throws(() => createLedgerEntry({ ...base, type: 'unknown' }), /Unsupported/);
  assert.throws(() => createLedgerEntry({ ...base, guildId: '' }), /guild and member/);
});

test('history is isolated by guild and user and paginates newest first', () => {
  const entries = [
    { ...createLedgerEntry({ ...base, transactionId: 'tx-old' }), createdAt: '2026-01-01T00:00:00.000Z' },
    { ...createLedgerEntry({ ...base, transactionId: 'tx-new' }), createdAt: '2026-01-03T00:00:00.000Z' },
    { ...createLedgerEntry({ ...base, transactionId: 'tx-other-user', userId: 'user-b' }), createdAt: '2026-01-04T00:00:00.000Z' },
    { ...createLedgerEntry({ ...base, transactionId: 'tx-other-guild', guildId: 'guild-b' }), createdAt: '2026-01-05T00:00:00.000Z' },
  ];
  assert.deepEqual(getLedgerHistory(entries, 'guild-a', 'user-a', 1, 0).map(item => item.transactionId), ['tx-new']);
  assert.deepEqual(getLedgerHistory(entries, 'guild-a', 'user-a', 10, 1).map(item => item.transactionId), ['tx-old']);
});

test('history clamps page size and offset', () => {
  const entries = Array.from({ length: 30 }, (_, index) => ({
    ...createLedgerEntry({ ...base, transactionId: 'tx-' + index }),
    createdAt: new Date(2026, 0, 1, 0, index).toISOString(),
  }));
  assert.equal(getLedgerHistory(entries, 'guild-a', 'user-a', 500, -10).length, 25);
});
