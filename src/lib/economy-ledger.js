const ENTRY_TYPES = new Set(['credit', 'debit', 'daily', 'work', 'purchase', 'transfer_in', 'transfer_out', 'quest_daily', 'quest_weekly']);

export function createLedgerEntry(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Invalid economy ledger entry.');
  const { guildId, userId, type, amount, balance, counterpartyId = null, transactionId, description = '' } = input;
  if (typeof guildId !== 'string' || !guildId || typeof userId !== 'string' || !userId) throw new Error('Ledger entries require a guild and member.');
  if (!ENTRY_TYPES.has(type)) throw new Error('Unsupported economy transaction type.');
  if (!Number.isSafeInteger(amount) || amount < 1 || !Number.isSafeInteger(balance) || balance < 0) throw new Error('Ledger amounts and balances must be valid non-negative integers.');
  if (counterpartyId !== null && (typeof counterpartyId !== 'string' || !counterpartyId)) throw new Error('Invalid transaction counterparty.');
  if (typeof transactionId !== 'string' || !transactionId) throw new Error('A transaction ID is required.');
  return {
    id: transactionId + ':' + userId + ':' + type,
    transactionId,
    guildId,
    userId,
    type,
    amount,
    balance,
    counterpartyId,
    description: String(description).slice(0, 120),
    createdAt: new Date().toISOString(),
  };
}

export function getLedgerHistory(entries, guildId, userId, limit = 10, offset = 0) {
  if (!Array.isArray(entries) || typeof guildId !== 'string' || !guildId || typeof userId !== 'string' || !userId) return [];
  const safeLimit = Number.isSafeInteger(limit) ? Math.min(25, Math.max(1, limit)) : 10;
  const safeOffset = Number.isSafeInteger(offset) ? Math.max(0, offset) : 0;
  return entries
    .filter(entry => entry.guildId === guildId && entry.userId === userId)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(safeOffset, safeOffset + safeLimit)
    .map(entry => ({ ...entry }));
}
