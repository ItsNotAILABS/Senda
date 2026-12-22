/**
 * Opaque Solana transaction ID helpers supporting both:
 * - Legacy / v0 base58 signatures (80-90 base58 characters)
 * - Version 2 transaction IDs (64 lowercase hex characters, used for both Ed25519 and ML-DSA-44 v2 txs)
 */

export const LEGACY_TX_ID_RE = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
export const V2_TX_ID_RE = /^[0-9a-f]{64}$/;
export const SOLANA_TX_ID_RE = /^(?:[1-9A-HJ-NP-Za-km-z]{80,90}|[0-9a-f]{64})$/;

/** Base58 pattern for raw ML-DSA-44 signature returned in JSON encoding signatures[0] (~5,099 chars). */
const RAW_ML_DSA_JSON_SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{4500,5600}$/;

export function isLegacyTransactionId(value) {
  return typeof value === "string" && LEGACY_TX_ID_RE.test(value);
}

export function isV2TransactionId(value) {
  return typeof value === "string" && V2_TX_ID_RE.test(value);
}

export function isSolanaTransactionId(value) {
  return typeof value === "string" && SOLANA_TX_ID_RE.test(value);
}

export function classifyTransactionId(value) {
  if (isLegacyTransactionId(value)) return "legacy-base58";
  if (isV2TransactionId(value)) return "v2-hex";
  return "invalid";
}

/**
 * True when a string looks like the raw ML-DSA-44 signature that Edgenet returns in
 * JSON encoding `transaction.signatures[0]` (~5,099 base58 chars).
 * Lookups by this value fail with Invalid param: WrongSize; always use the 64-char hex ID.
 */
export function isRawMlDsaJsonSignature(value) {
  return typeof value === "string" && RAW_ML_DSA_JSON_SIG_RE.test(value);
}

/**
 * Filter rows from `getSignaturesForAddress`, keeping both legacy base58 signatures
 * and v2 64-char lowercase hex transaction IDs in mixed address histories.
 */
export function filterMixedSignatureRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter((row) => isSolanaTransactionId(row?.signature));
}

/**
 * Verify that an RPC `getTransaction` response matches the queried transaction ID.
 * - For legacy/v0 (base58 ID): `transaction.signatures[0]` must equal `txId`.
 * - For v2 (64-char hex ID): `transaction.signatures[0]` holds the raw base58 signature
 *   (88 chars for Ed25519, ~5,099 chars for ML-DSA-44), NOT the hex ID, so we require
 *   a non-empty signatures array and never compare `signatures[0]` to the hex ID.
 */
export function rpcTransactionMatchesId(tx, txId) {
  if (!tx || !isSolanaTransactionId(txId)) return false;
  const sigs = tx.transaction?.signatures;
  if (!Array.isArray(sigs) || sigs.length === 0 || typeof sigs[0] !== "string" || !sigs[0].length) {
    return false;
  }
  if (isV2TransactionId(txId)) {
    return tx.version === 2 || tx.version === "2";
  }
  return sigs[0] === txId;
}
