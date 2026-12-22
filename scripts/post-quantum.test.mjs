import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

import {
  EDGENET_CLUSTER,
  MAX_SUPPORTED_TRANSACTION_VERSION,
  PACKET_LIMITS,
  V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES,
  V2_WIRE,
  classifySolanaAddress,
  classifyTransactionId,
  filterMixedSignatureRows,
  inspectTrailingV2Signature,
  inspectWireTransaction,
  isLegacyTransactionId,
  isRawMlDsaJsonSignature,
  isSolanaTransactionId,
  isV2TransactionId,
  isV2WireTransaction,
  rpcTransactionMatchesId,
  v2TransactionConfig,
  validateTransactionPacketSize,
} from "../src/lib/post-quantum/index.mjs";
import { firstSignatureFromWire } from "../src/lib/spl-instructions.mjs";
import { decodeBase64 } from "../src/lib/ed25519-wallet.mjs";
import { waitForChainConfirmation } from "../src/lib/confirmation-gate.mjs";
import { recordSubmission } from "../src/lib/tx-journal.mjs";
import { mergeActivityWithRecovery } from "../src/lib/wallet-activity-core.mjs";
import { persistVerifiedReceipts } from "../src/lib/wallet-chain-receipt-index.mjs";
import { verifyRawUsdcReferenceTransaction } from "../services/senda-gateway/solana-pay-proof.mjs";
import { callTool } from "../mcp/tools.mjs";

const LEGACY_SIG = "2aUAt1jRbhVxGgYSRhmofAvTrB6E4DVRmXoVm3TqdmUg1TFQqVW4w6etPFTvxprKwgYpLgDfHAzihxzca5yCnz4a";
const V2_HEX_MLDSA = "5f2cd2917fcbff4177e1970cf04a92125f3ec9ca4cdccc0016154022ed56c2dc";
const V2_HEX_ED25519 = "4775f28deb11d39d51c34c3f1b07e2b3f98abe198472db4d74f878e1ba125b38";
const RAW_MLDSA_SIG0 = "2".repeat(5099);
const OWNER = "HiWoG4a3VuwYHJrk9VU9DYt7AMmJSKPDM3JqMLcYj4Dp";

test("opaque transaction ID classification accepts legacy base58 and v2 64-char hex", () => {
  assert.equal(isLegacyTransactionId(LEGACY_SIG), true);
  assert.equal(isV2TransactionId(LEGACY_SIG), false);
  assert.equal(isSolanaTransactionId(LEGACY_SIG), true);
  assert.equal(classifyTransactionId(LEGACY_SIG), "legacy-base58");

  assert.equal(isV2TransactionId(V2_HEX_MLDSA), true);
  assert.equal(isLegacyTransactionId(V2_HEX_MLDSA), false);
  assert.equal(isSolanaTransactionId(V2_HEX_MLDSA), true);
  assert.equal(classifyTransactionId(V2_HEX_MLDSA), "v2-hex");

  assert.equal(classifyTransactionId(V2_HEX_MLDSA.toUpperCase()), "invalid");
  assert.equal(classifyTransactionId("too-short"), "invalid");
  assert.equal(classifyTransactionId(RAW_MLDSA_SIG0), "invalid");
  assert.equal(isRawMlDsaJsonSignature(RAW_MLDSA_SIG0), true);
  assert.equal(isRawMlDsaJsonSignature(V2_HEX_MLDSA), false);
});

test("mixed getSignaturesForAddress history keeps both legacy base58 and v2 hex IDs", () => {
  const rows = [
    { signature: LEGACY_SIG, slot: 10 },
    { signature: V2_HEX_ED25519, slot: 11 },
    { signature: V2_HEX_MLDSA, slot: 12 },
    { signature: RAW_MLDSA_SIG0, slot: 13 },
    { signature: "bad", slot: 14 },
  ];
  const kept = filterMixedSignatureRows(rows);
  assert.deepEqual(
    kept.map((r) => r.signature),
    [LEGACY_SIG, V2_HEX_ED25519, V2_HEX_MLDSA]
  );
});

test("rpcTransactionMatchesId checks signatures[0] for legacy but never compares v2 hex ID to raw signatures[0]", () => {
  assert.equal(rpcTransactionMatchesId({ version: "legacy", transaction: { signatures: [LEGACY_SIG] } }, LEGACY_SIG), true);
  assert.equal(rpcTransactionMatchesId({ version: "legacy", transaction: { signatures: ["other"] } }, LEGACY_SIG), false);
  assert.equal(rpcTransactionMatchesId({ version: 2, transaction: { signatures: [RAW_MLDSA_SIG0] } }, V2_HEX_MLDSA), true);
  assert.equal(rpcTransactionMatchesId({ version: 2, transaction: { signatures: [LEGACY_SIG] } }, V2_HEX_ED25519), true);
  assert.equal(rpcTransactionMatchesId({ version: 0, transaction: { signatures: [RAW_MLDSA_SIG0] } }, V2_HEX_MLDSA), false);
});

test("real Edgenet wire fixtures: v2 parsing, trailing ML-DSA-44 signature, packet limits, and firstSignatureFromWire guard", async () => {
  const fixturesDir = new URL("../research/post-quantum/fixtures/", import.meta.url);
  const readB64 = async (name) => (await readFile(new URL(name, fixturesDir), "utf8")).trim();

  const legacyB64 = await readB64("wire-usdc_checkout-legacy_Ed25519.b64");
  const v2EdB64 = await readB64("wire-usdc_checkout-v2_Ed25519.b64");
  const v2MlB64 = await readB64("wire-usdc_checkout-v2_ML-DSA-44.b64");
  const v2MlAtaB64 = await readB64("wire-usdc_checkout_new_dest_ata-v2_ML-DSA-44.b64");

  const legacyWire = decodeBase64(legacyB64);
  assert.equal(legacyWire.length, 423);
  assert.equal(isV2WireTransaction(legacyWire), false);
  assert.equal(inspectWireTransaction(legacyWire).version, "legacy");
  assert.equal(firstSignatureFromWire(legacyWire).length >= 80, true);

  const v2EdWire = decodeBase64(v2EdB64);
  assert.equal(v2EdWire.length, 439);
  assert.equal(isV2WireTransaction(v2EdWire), true);
  assert.equal(inspectWireTransaction(v2EdWire).version, 2);
  const edSig = inspectTrailingV2Signature(v2EdWire);
  assert.equal(edSig?.scheme, "ed25519");
  assert.equal(edSig?.totalBytes, V2_WIRE.ed25519TypedSignatureBytes);
  assert.throws(() => firstSignatureFromWire(v2EdWire), /v2 transactions/i);

  assert.equal(v2MlB64.length, 5480);
  const v2MlWire = decodeBase64(v2MlB64);
  assert.equal(v2MlWire.length, 4108);
  assert.equal(isV2WireTransaction(v2MlWire), true);
  const mlInfo = inspectWireTransaction(v2MlWire);
  assert.equal(mlInfo.version, 2);
  assert.equal(mlInfo.fits4Kb, false);
  assert.equal(mlInfo.fits8Kb, true);
  const mlSig = inspectTrailingV2Signature(v2MlWire);
  assert.equal(mlSig?.scheme, "ml-dsa-44");
  assert.equal(mlSig?.schemeByte, 0x01);
  assert.equal(typeof mlSig?.bump, 'number');
  assert.equal(mlSig?.totalBytes, 3734);
  assert.throws(() => firstSignatureFromWire(v2MlWire), /v2 transactions/i);

  const v2MlAtaWire = decodeBase64(v2MlAtaB64);
  assert.equal(v2MlAtaWire.length, 4215);
  assert.equal(inspectWireTransaction(v2MlAtaWire).fits8Kb, true);

  // Oversized legacy (>1,232 B) is still rejected; oversized v2 (>8,192 B) rejected at 8 KB, allowed at 12 KB
  const bigLegacy = new Uint8Array(1500);
  bigLegacy[0] = 0x01;
  assert.throws(() => validateTransactionPacketSize(bigLegacy), /packet size/i);

  const dualMlDsaBatch = new Uint8Array(8313);
  dualMlDsaBatch[0] = 0x82;
  assert.throws(() => validateTransactionPacketSize(dualMlDsaBatch), /packet size/i);
  assert.equal(validateTransactionPacketSize(dualMlDsaBatch, { maxV2Bytes: PACKET_LIMITS.v2FutureBytes }).length, 8313);
});

test("v2TransactionConfig sets 10 MiB loaded-accounts-data limit by default", () => {
  const cfg = v2TransactionConfig();
  assert.equal(cfg.version, 2);
  assert.equal(cfg.loadedAccountsDataSizeLimit, V2_LOADED_ACCOUNTS_DATA_LIMIT_BYTES);
  assert.equal(cfg.loadedAccountsDataSizeLimit, 10 * 1024 * 1024);
});

test("classifySolanaAddress does not treat off-curve addresses as proof of a PDA", () => {
  const on = classifySolanaAddress(OWNER, { onCurve: true });
  assert.equal(on.classification, "on-curve-ed25519");
  assert.equal(on.couldBePda, false);
  assert.equal(on.couldBeMlDsaWallet, false);

  const off = classifySolanaAddress("OffCurveMlDsaWallet1111111111111111111111111", { onCurve: false });
  assert.equal(off.classification, "off-curve-pda-or-pq-wallet");
  assert.equal(off.couldBePda, true);
  assert.equal(off.couldBeMlDsaWallet, true);
});

test("tx-journal, confirmation-gate, wallet-activity-core, and Postgres migration 0026 accept v2 hex IDs", async () => {
  const store = new Map();
  const storage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  const rec = recordSubmission(storage, {
    signature: V2_HEX_MLDSA,
    owner: OWNER,
    kind: "send",
    amountRaw: "1000000",
    asset: "USDC",
    destination: OWNER,
  });
  assert.equal(rec.signature, V2_HEX_MLDSA);

  const confirmed = await waitForChainConfirmation(
    V2_HEX_MLDSA,
    async () => ({ confirmationStatus: "finalized", err: null, slot: 2347174 }),
    { sleep: async () => {}, attempts: 2, pauseMs: 1 }
  );
  assert.equal(confirmed.confirmationStatus, "finalized");

  const merged = mergeActivityWithRecovery({
    owner: OWNER,
    chain: [
      { signature: V2_HEX_MLDSA, network: "mainnet-beta", owner: OWNER, status: "finalized", source: "solana-rpc", slot: 100, blockTime: 1700000000, kind: "transaction", deltaUsdcRaw: null, observedAt: 1700000000000 },
      { signature: LEGACY_SIG, network: "mainnet-beta", owner: OWNER, status: "finalized", source: "solana-rpc", slot: 99, blockTime: 1700000000, kind: "transaction", deltaUsdcRaw: null, observedAt: 1700000000000 },
    ],
    local: [],
    now: 1700000000000,
  });
  assert.equal(merged.length, 2);

  // Migration 0011 + 0026 in PGlite accepts both legacy base58 and v2 64-char hex IDs
  const db = new PGlite();
  await db.exec(await readFile(new URL("../migrations/0011_wallet_chain_receipt.sql", import.meta.url), "utf8"));
  await db.exec(await readFile(new URL("../migrations/0026_post_quantum_tx_ids.sql", import.meta.url), "utf8"));
  await persistVerifiedReceipts(
    (sql, params) => db.query(sql, params),
    [
      { signature: LEGACY_SIG, network: "mainnet-beta", owner: OWNER, status: "finalized", source: "solana-rpc", slot: 10, blockTime: 1700000000, deltaUsdcRaw: "-1000000", observedAt: 1700000000000 },
      { signature: V2_HEX_MLDSA, network: "mainnet-beta", owner: OWNER, status: "finalized", source: "solana-rpc", slot: 11, blockTime: 1700000010, deltaUsdcRaw: "-2000000", observedAt: 1700000010000 },
    ],
    OWNER
  );
  const rows = await db.query("SELECT signature FROM wallet_chain_receipt ORDER BY slot ASC");
  assert.deepEqual(rows.rows.map((r) => r.signature), [LEGACY_SIG, V2_HEX_MLDSA]);
  await db.close();
});

test("MCP post_quantum_spec tool returns Edgenet parameters and classifies transaction IDs", async () => {
  const res = await callTool("post_quantum_spec", { transactionId: V2_HEX_MLDSA });
  assert.equal(res.maxSupportedTransactionVersion, MAX_SUPPORTED_TRANSACTION_VERSION);
  assert.equal(res.cluster.genesisHash, EDGENET_CLUSTER.genesisHash);
  assert.equal(res.inspectedTransactionId.kind, "v2-hex");
  assert.equal(res.packetLimits.v2CurrentBytes, 8192);
});
