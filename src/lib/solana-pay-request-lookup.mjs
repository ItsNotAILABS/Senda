import bs58 from "bs58";
import { centsToUsdcRaw, USDC_DECIMALS } from "./usdc-amount.mjs";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const SIG = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const MISSING = { paid: false, reason: "No finalized payment matches this reference and exact amount yet." };

/** Solana Pay requires the request reference as a read-only non-signer on the final transfer. */
function exactRequest(tx, signature, payment) {
  const { recipient, recipientAta, mint, reference, cents } = payment;
  const msg = tx?.transaction?.message;
  const meta = tx?.meta;
  if (meta?.err !== null || tx?.transaction?.signatures?.[0] !== signature || !Array.isArray(msg?.accountKeys) ||
      !Array.isArray(msg.instructions) || !Array.isArray(meta.preTokenBalances) || !Array.isArray(meta.postTokenBalances)) return false;
  const header = msg.header;
  const staticKeys = msg.accountKeys;
  const signers = header?.numRequiredSignatures;
  const readonly = header?.numReadonlyUnsignedAccounts;
  if (!Number.isInteger(signers) || signers < 1 || signers > staticKeys.length ||
      !Number.isInteger(readonly) || readonly < 0 || readonly > staticKeys.length - signers) return false;
  const loaded = meta.loadedAddresses;
  const writableLoaded = loaded?.writable ?? [];
  const readonlyLoaded = loaded?.readonly ?? [];
  if (!Array.isArray(writableLoaded) || !Array.isArray(readonlyLoaded)) return false;
  const keys = [...staticKeys, ...writableLoaded, ...readonlyLoaded];
  const last = msg.instructions.at(-1);
  const idx = last?.accounts;
  if (keys[last?.programIdIndex] !== TOKEN_PROGRAM || !Array.isArray(idx) ||
      !idx.every((i) => Number.isInteger(i) && i >= 0 && i < keys.length) ||
      typeof last?.data !== "string" || last.data.length > 24) return false;
  const referenceIndex = idx.at(-1);
  const referenceReadonly = referenceIndex >= staticKeys.length + writableLoaded.length ||
    (referenceIndex < staticKeys.length && referenceIndex >= staticKeys.length - readonly);
  if (!referenceReadonly || keys[referenceIndex] !== reference) return false;
  let data;
  try { data = bs58.decode(last.data); } catch { return false; }
  const checked = data.length === 10 && data[0] === 12 && data[9] === USDC_DECIMALS && keys[idx[1]] === mint;
  const unchecked = data.length === 9 && data[0] === 3;
  if ((!checked && !unchecked) || idx.length !== (checked ? 5 : 4)) return false;
  const targetIndex = idx[checked ? 2 : 1];
  if (keys[targetIndex] !== recipientAta || idx[0] === targetIndex) return false;
  const raw = centsToUsdcRaw(cents);
  if (new DataView(data.buffer, data.byteOffset, data.byteLength).getBigUint64(1, true) !== raw) return false;
  const balance = (rows, optional) => {
    const matching = rows.filter((row) => row?.accountIndex === targetIndex);
    if (!matching.length && optional) return 0n;
    if (matching.length !== 1) return null;
    const row = matching[0];
    const amount = row?.uiTokenAmount?.amount;
    if (row.owner !== recipient || row.mint !== mint || row.uiTokenAmount?.decimals !== USDC_DECIMALS ||
        typeof amount !== "string" || !/^\d{1,20}$/.test(amount)) return null;
    const value = BigInt(amount);
    return value <= (1n << 64n) - 1n ? value : null;
  };
  const before = balance(meta.preTokenBalances, true);
  const after = balance(meta.postTokenBalances, false);
  return before !== null && after !== null && after - before === raw;
}

export async function findVerifiedUsdcRequestPayment(rpc, payment) {
  const candidates = await rpc("getSignaturesForAddress", [payment.reference, { limit: 10, commitment: "finalized" }]);
  if (!Array.isArray(candidates)) return MISSING;
  for (const row of candidates.slice(0, 10)) {
    if (row?.err !== null || typeof row.signature !== "string" || !SIG.test(row.signature)) continue;
    const tx = await rpc("getTransaction", [row.signature, { encoding: "json", commitment: "finalized", maxSupportedTransactionVersion: 0 }]);
    if (exactRequest(tx, row.signature, payment)) return { paid: true, signature: row.signature, reason: "Finalized payment verified." };
  }
  return MISSING;
}
