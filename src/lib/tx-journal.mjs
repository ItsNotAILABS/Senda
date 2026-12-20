/** Recoverable, wallet-scoped record of Solana submissions. This is NOT an audited ledger. */
export const JOURNAL_KEY = 'senda.tx-journal.v1';
const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const STATES = new Set(['pending', 'confirmed', 'finalized', 'failed']);
const KINDS = new Set(['swap', 'send']);
const LIMIT = 80;
const RANK = { pending: 0, confirmed: 1, finalized: 2, failed: 2 };

function records(storage) {
  if (!storage || typeof storage.getItem !== 'function' || typeof storage.setItem !== 'function') {
    throw new Error('Transaction recovery storage is unavailable. Do not repeat an uncertain transaction.');
  }
  let raw;
  try { raw = JSON.parse(storage.getItem(JOURNAL_KEY) || '[]'); }
  catch { throw new Error('Transaction recovery records are unreadable. Do not send again until checked.'); }
  if (!Array.isArray(raw)) throw new Error('Transaction recovery records are invalid.');
  const valid = (r) => r && typeof r === 'object' && SIGNATURE.test(r.signature) &&
    ADDRESS.test(r.owner) && STATES.has(r.status) && KINDS.has(r.kind) &&
    typeof r.amountRaw === 'string' && /^\d+$/.test(r.amountRaw) &&
    typeof r.asset === 'string' && typeof r.destination === 'string' &&
    Number.isSafeInteger(r.submittedAt) && r.submittedAt > 0;
  if (!raw.every(valid)) throw new Error('Transaction recovery records contain invalid entries. Review the chain before sending.');
  return raw;
}
function persist(storage, rows) {
  const sorted = [...rows].sort((a, b) => b.submittedAt - a.submittedAt);
  const unresolved = sorted.filter((r) => r.status === 'pending' || r.status === 'confirmed');
  if (unresolved.length > LIMIT) throw new Error('Too many unresolved transaction records. Reconcile them before sending.');
  const resolved = sorted.filter((r) => r.status === 'failed' || r.status === 'finalized');
  const retained = [...unresolved, ...resolved.slice(0, LIMIT - unresolved.length)];
  storage.setItem(JOURNAL_KEY, JSON.stringify(retained.sort((a, b) => b.submittedAt - a.submittedAt)));
}
export function listTransactions(storage, owner) {
  if (owner != null && !ADDRESS.test(owner)) return [];
  const rows = records(storage);
  return owner ? rows.filter((r) => r.owner === owner) : rows;
}
export function assertNoPendingDuplicate(storage, candidate, now = Date.now()) {
  const rows = records(storage);
  if (rows.filter((r) => r.status === 'pending' || r.status === 'confirmed').length >= LIMIT) {
    throw new Error('Recovery journal is full of unresolved transactions. Reconcile before signing.');
  }
  for (const row of rows) {
    if (row.status !== 'pending') continue;
    if (row.owner === candidate.owner && row.kind === candidate.kind &&
        row.asset === candidate.asset && row.destination === candidate.destination &&
        row.amountRaw === String(candidate.amountRaw)) {
      throw new Error('A matching transfer may already be on-chain (' + row.signature + '). Check its status before signing again.');
    }
  }
}
export function recordSubmission(storage, candidate, now = Date.now()) {
  const { signature, owner, kind, asset, destination, lastValidBlockHeight } = candidate;
  const amountRaw = String(candidate.amountRaw);
  if (!SIGNATURE.test(signature) || !ADDRESS.test(owner) || !KINDS.has(kind) ||
      typeof asset !== 'string' || !asset || typeof destination !== 'string' || !destination ||
      !/^\d+$/.test(amountRaw) || BigInt(amountRaw) <= 0n ||
      !Number.isSafeInteger(now) || now <= 0) {
    throw new Error('Invalid transaction metadata. Check the submitted signature on-chain.');
  }
  const rows = records(storage);
  const existing = rows.find((r) => r.signature === signature);
  if (existing) {
    if (existing.owner !== owner || existing.amountRaw !== amountRaw || existing.kind !== kind ||
        existing.asset !== asset || existing.destination !== destination) {
      throw new Error('Conflicting signature metadata.');
    }
    return existing;
  }
  const entry = { signature, owner, kind, asset, destination, amountRaw, submittedAt: now, checkedAt: now, status: 'pending' };
  // Expiry evidence belongs only to this native, signed submission. Legacy rows can omit it.
  if (kind === 'send' && Number.isSafeInteger(lastValidBlockHeight) && lastValidBlockHeight > 0) {
    entry.lastValidBlockHeight = lastValidBlockHeight;
  }
  try { persist(storage, [entry, ...rows]); }
  catch { throw new Error('Transaction ' + signature + ' was submitted but could not be saved locally. Verify it on-chain before retrying.'); }
  return entry;
}
export function observeTransaction(storage, owner, signature, chainStatus, now = Date.now()) {
  const rows = records(storage);
  const index = rows.findIndex((r) => r.owner === owner && r.signature === signature);
  if (index < 0) return null;
  const old = rows[index];
  if (old.status === 'finalized' || old.status === 'failed') return old;
  let next = old.status;
  if (chainStatus && typeof chainStatus === 'object') {
    if (chainStatus.err != null && (old.kind !== 'send' || chainStatus.confirmationStatus === 'finalized')) next = 'failed';
    else if (chainStatus.err === null && chainStatus.confirmationStatus === 'finalized') next = 'finalized';
    else if (chainStatus.err === null && chainStatus.confirmationStatus === 'confirmed') next = 'confirmed';
  }
  if (old.status === 'confirmed' && next === 'pending') next = 'confirmed';
  const updated = { ...old, status: next, checkedAt: now };
  rows[index] = updated;
  persist(storage, rows);
  return updated;
}
/** Used only after a fresh history-inclusive null beyond the signed send's finalized expiry. */
export function recordExpiredSend(storage, owner, signature, height, now = Date.now()) {
  const rows = records(storage);
  const index = rows.findIndex((r) => r.owner === owner && r.signature === signature && r.kind === 'send');
  if (index < 0) return null;
  const row = rows[index];
  if (row.status !== 'pending' || !Number.isSafeInteger(row.lastValidBlockHeight) || row.lastValidBlockHeight <= 0 ||
      !Number.isSafeInteger(height) || height <= row.lastValidBlockHeight) return row;
  const updated = { ...row, status: 'failed', expiredUnseen: true, checkedAt: now };
  rows[index] = updated;
  persist(storage, rows);
  return updated;
}
/** One RPC request for up to 20 signatures. Missing or malformed statuses never prove success. */
export async function reconcileTransactions(storage, owner, rpc, now = Date.now()) {
  if (!ADDRESS.test(owner)) return [];
  const open = listTransactions(storage, owner).filter((r) => r.status === 'pending' || r.status === 'confirmed').slice(0, 20);
  if (!open.length) return listTransactions(storage, owner);
  const response = await rpc('getSignatureStatuses', [open.map((r) => r.signature), { searchTransactionHistory: true }]);
  const values = response?.value;
  if (!Array.isArray(values) || values.length !== open.length) return listTransactions(storage, owner);
  open.forEach((r, index) => {
    const status = values[index];
    if (status && typeof status === 'object') observeTransaction(storage, owner, r.signature, status, now);
  });
  return listTransactions(storage, owner);
}

/** Bring this browser's journal up to a file from another screen. A different wallet is refused. Status never moves backward. */
export function mergeRecovered(storage, owner, incoming) {
  if (!ADDRESS.test(owner)) throw new Error("That is not the wallet this journal belongs to.");
  if (!Array.isArray(incoming)) throw new Error("The recovery file has no journal.");
  const rows = records(storage).filter((row) => row.owner === owner);
  const others = records(storage).filter((row) => row.owner !== owner);
  for (const row of incoming) {
    if (!row || row.owner !== owner) throw new Error("That file is for a different wallet. Nothing was replaced.");
    if (!SIGNATURE.test(row.signature) || !STATES.has(row.status) || !KINDS.has(row.kind) || !/^\d+$/.test(String(row.amountRaw))) {
      throw new Error("The recovery file has a receipt this desk will not trust.");
    }
    const have = rows.find((item) => item.signature === row.signature);
    if (!have) {
      // An imported file cannot prove the locally signed transaction's blockhash window.
      const { lastValidBlockHeight: _untrustedExpiry, ...recoverable } = row;
      rows.push({ ...recoverable, amountRaw: String(row.amountRaw) });
      continue;
    }
    if (have.status === "finalized" || have.status === "failed") continue;
    if (RANK[row.status] > RANK[have.status] && row.status !== "failed") {
      have.status = row.status;
      have.checkedAt = Math.max(have.checkedAt, row.checkedAt || have.checkedAt);
    }
  }
  persist(storage, [...rows, ...others]);
  return listTransactions(storage, owner);
}
