# Post-Quantum Readiness on Solana: Firsthand Edgenet ML-DSA-44 Measurements and Native Senda v2 Compatibility

**Author:** Senda Engineering (ItsNotAI Labs)  
**Date:** December 22, 2026  
**Cluster Measured:** Solana Edgenet (`https://edgenet.solana.com`, `solana-core 5.0.0-alpha.2`, feature-set `1495167912`, genesis `wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk`)  
**Repository:** `ItsNotAILABS/Senda` (Release `1.0.50`)

---

## Abstract

Solana is actively building native post-quantum transaction signing through Version 2 (`v2`) transactions and ML-DSA-44 typed signatures, tested publicly on Solana Edgenet (`Agave 5.0.0-alpha.2`). While public specifications describe the byte overhead of ML-DSA-44 signatures and the move from 1,232-byte packets toward 8 KB and 12 KB limits, real production payment and agent desks encounter concrete protocol and read-path breaks that only appear when real transaction shapes are serialized, submitted, finalized, and read back from chain.

On December 22, 2026, Senda ran a bounded firsthand spike against Solana Edgenet using `@solana/kit 8.7.0-experimental-20261222145545` and `@noble/post-quantum 0.8.1`. Seven transactions — spanning legacy Ed25519, v2 Ed25519, and v2 ML-DSA-44 SOL transfers and USDC-layout checkouts — landed and finalized on Edgenet, with on-chain wire byte lengths matching local serialization in every case. Eleven Senda production shapes were also serialized and evaluated against 1,232-byte, 4,096-byte, 8,192-byte, and 12,288-byte packet limits.

The spike revealed that the largest breaking change for Solana applications is not signature size alone, but **transaction identity**: every v2 transaction — even one signed solely with Ed25519 — is identified by a **64-character lowercase hexadecimal ID** rather than an 80–90 character base58 signature. It also uncovered two read-path behaviors that surfaced only by querying Edgenet live: JSON-encoded `getTransaction` responses still place the raw signature in `transaction.signatures[0]` (5,099 base58 characters for ML-DSA-44), and lookups by that value fail; and `getSignaturesForAddress` returns mixed histories containing both 64-character hex v2 IDs and 80–90 character base58 legacy signatures.

This paper documents Senda's firsthand measurements, the exact Ed25519 assumptions uncovered across Senda's TypeScript, Python, Rust, Go, and PostgreSQL layers, and the native post-quantum compatibility module (`src/lib/post-quantum/`) now shipped in Senda `1.0.50`.

---

## 1. Solana Edgenet Environment and Methodology

All measurements were taken on Tuesday, December 22, 2026 (4:42–5:40 PM CT, with a follow-up live read-only RPC snapshot at 5:25 PM CT) against `https://edgenet.solana.com`. No mainnet or devnet deployments were performed, and no real SOL was spent; only Edgenet RPC airdrops to throwaway keys (never persisted) were used.

### Recorded Cluster Parameters

| Parameter | Observed Value |
|---|---|
| RPC Endpoint | `https://edgenet.solana.com` |
| `getHealth` | `ok` |
| `solana-core` | `5.0.0-alpha.2` |
| `feature-set` | `1495167912` |
| `getGenesisHash` | `wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk` |
| Snapshot Epoch / Slot | Epoch `260`, Slot `2,347,174` (`866,747` transactions) |
| Token Account Rent Exemption (165 B) | `2,039,280` lamports |
| Base Fee per Signature | `5,000` lamports (identical for v2 Ed25519 and v2 ML-DSA-44) |
| Expected Edgenet Cluster Close | ~December 24, 2026 |
| Public Solana Roadmap Targets | 8 KB packet limit: January 2027; 12 KB packet limit + ML-DSA-44: February 2027 |

### Wire Format Observed On-Chain

A Solana v2 transaction starts with version byte `0x82`, followed by the serialized message, with **typed signatures appended at the end** (reversing the legacy/v0 layout where a compact-u16 signature count and 64-byte Ed25519 signatures sit at byte offset 0):

- **v2 Ed25519 typed signature:** `0x00` (1-byte scheme) + 64-byte signature = **65 bytes**.
- **v2 ML-DSA-44 typed signature:** `0x01` (1-byte scheme) + 1-byte address bump (e.g., `0xfe` or `0xff`) + 1,312-byte public key + 2,420-byte signature = **3,734 bytes**.
- **Per-signer overhead:** One ML-DSA-44 signer adds exactly **3,669 bytes** over a v2 Ed25519 signer (`3,734 - 65`).

---

## 2. Firsthand Transaction Measurements

### 2.1 Landed and Finalized on Edgenet

Every landed transaction finalized with `err: null` and was read back via `getTransaction` with `encoding: "base64"` and `maxSupportedTransactionVersion: 2`. In all seven cases, the on-chain byte count matched local serialization exactly. Because Edgenet has no USDC mint, checkouts used a 6-decimal test mint with the same SPL Token `TransferChecked` instruction layout.

| Senda Shape | Variant | On-Chain Bytes | Status | Canonical Transaction ID |
|---|---|---:|---|---|
| SOL transfer | Legacy + Ed25519 | 215 | Finalized, ok | `4M92j9KVYtKt8EyF…YaeAv` (88-char base58) |
| SOL transfer | v2 + Ed25519 | 229 | Finalized, ok | `e7e450fbe650aded…12b5` (64-char hex) |
| SOL transfer | v2 + ML-DSA-44 | 3,898 | Finalized, ok | `0e342b58ac85ea4b…2103` (64-char hex) |
| USDC checkout (priority fee + TransferChecked + memo), test mint | Legacy + Ed25519 | 423 | Finalized, ok | `2aUAt1jRbhVxGgYS…Cnz4a` (88-char base58) |
| USDC checkout, test mint | v2 + Ed25519 | 439 | Finalized, ok | `4775f28deb11d39d…5b38` (64-char hex) |
| USDC checkout, test mint | v2 + ML-DSA-44 | 4,108 | Finalized, ok | `5f2cd2917fcbff41…c2dc` (64-char hex) |
| USDC checkout + create destination ATA, test mint | v2 + ML-DSA-44 | 4,215 | Finalized, ok | `3b89e077c48149a2…17f4` (64-char hex) |

**Loaded-accounts-data-size finding:** The v2 ML-DSA-44 checkout that creates the destination Associated Token Account (`4,215` bytes) initially failed with `MaxLoadedAccountsDataSizeExceeded` when the v2 message carried a `256 KiB` loaded-accounts-data limit. Raising the explicit v2 limit to `10 MiB` allowed it to finalize cleanly.

### 2.2 Full Senda Production Shapes (Serialized with Experimental SDK)

The table below includes Senda's full instruction shapes (including the extra read-only memo reference account, which adds 33 bytes, and the `agent-treasury` `spend_to` instruction layout from `gateway/chain-client-v3.mjs`).

| Senda Production Shape | Legacy Ed25519 | v2 Ed25519 | v2 ML-DSA-44 | Fits 1,232 B | Fits 4,096 B | Fits 8,192 B | Fits 12,288 B | Headroom at 8,192 B |
|---|---:|---:|---:|---|---|---|---|---:|
| SOL transfer | 215 | 229 | 3,898 | No | Yes | Yes | Yes | 4,294 B |
| x402 exact USDC (priority fee + TransferChecked) | 323 | 338 | 4,007 | No | Yes | Yes | Yes | 4,185 B |
| USDC batch, 2 payments, existing ATAs | 372 | 388 | 4,057 | No | Yes | Yes | Yes | 4,135 B |
| Agent treasury v3 `spend_to` | 424 | 438 | 4,107 | No | **No** | Yes | Yes | 4,085 B |
| USDC checkout (with memo + reference) | 456 | 472 | 4,141 | No | **No** | Yes | Yes | 4,051 B |
| USDC batch, 2 payments, new ATAs | 520 | 538 | 4,207 | No | **No** | Yes | Yes | 3,985 B |
| USDC checkout + new destination ATA | 562 | 579 | 4,248 | No | **No** | Yes | Yes | 3,944 B |
| USDC batch, 6 payments (Senda max), existing ATAs | 568 | 588 | 4,257 | No | **No** | Yes | Yes | 3,935 B |
| USDC checkout + new ATA + desk fee | 611 | 629 | 4,298 | No | **No** | Yes | Yes | 3,894 B |
| USDC batch, 6 payments, new ATAs | 884 | 910 | 4,579 | No | **No** | Yes | Yes | 3,613 B |
| Sponsored SOL transfer (ML-DSA-44 fee payer + Ed25519 sender) | — | — | 3,995 | No | Yes | Yes | Yes | 4,197 B |

### Key Sizing Takeaways

1. **No ML-DSA-44 transaction fits today's 1,232-byte limit.** The smallest measured ML-DSA-44 transaction is 3,898 bytes.
2. **4,096 bytes is insufficient for core Senda commerce.** At 4 KB, a single ML-DSA-44 signer leaves only 362 bytes for the message — enough for a SOL transfer (164 B message), x402 exact USDC (272 B), or a 2-payment existing-ATA batch (322 B), but not for a USDC checkout (407 B), treasury `spend_to` (373 B), or any larger batch.
3. **8,192 bytes fits every single-signer Senda shape** with 3,613 to 4,294 bytes of headroom. This aligns directly with Solana's planned January 2027 8 KB packet increase ahead of ML-DSA-44 in February 2027.
4. **Dual ML-DSA-44 signers require 12,288 bytes for maximum batches.** Adding a second ML-DSA-44 signer (+3,734 bytes) pushes the 6-payment new-ATA batch from 4,579 B to **~8,313 B**, exceeding 8 KB and fitting comfortably in the February 2027 12 KB limit. A sponsored ML-DSA-44 checkout (~7,875 B) fits in 8 KB with ~300 B to spare.

---

## 3. Read-Path Findings Discovered Live on Edgenet

Querying the finalized transactions back from `https://edgenet.solana.com` exposed three operational behaviors that applications must handle before v2 reaches mainnet:

1. **Version 2 RPC opt-in is mandatory:** Querying a finalized v2 transaction with `maxSupportedTransactionVersion: 0` fails with JSON-RPC error `-32015`: *"Transaction version (2) is not supported by the requesting client. Please try the request again with the following configuration parameter: \"maxSupportedTransactionVersion\": 2"*.
2. **JSON `signatures[0]` is NOT the v2 transaction ID:** With `encoding: "json"`, Edgenet returns the raw signature in `transaction.signatures[0]` — 88 base58 characters for v2 Ed25519 and **5,099 base58 characters** for v2 ML-DSA-44. Looking up the v2 Ed25519 transaction by its `signatures[0]` returned `null`; looking up the ML-DSA-44 transaction by its 5,099-character `signatures[0]` returned JSON-RPC error `-32602: Invalid param: WrongSize`. Only the 64-character lowercase hex transaction ID resolves.
3. **Address histories mix ID formats:** `getSignaturesForAddress` for a fee payer that submitted both legacy and v2 transactions returned 87–88 character base58 signatures and 64-character lowercase hex IDs in the same response array. Any 80–90 character base58 filter silently drops all v2 rows.

---

## 4. Native Senda Post-Quantum Architecture (Release 1.0.50)

Rather than patching symptoms piecemeal, Senda `1.0.50` introduces a native, dependency-free post-quantum module at `src/lib/post-quantum/` and wires Senda's production codepaths to it:

### 4.1 Native Module (`src/lib/post-quantum/`)

- `edgenet-params.mjs` — Immutable constants for the measured Edgenet cluster, v2 wire byte sizes (`0x82`, `0x00` = 65 B, `0x01` = 3,734 B), packet limits (1,232 / 4,096 / 8,192 / 12,288 B), roadmap targets, and all measured Senda shapes.
- `tx-id.mjs` — Opaque transaction ID validators and classifiers (`isLegacyTransactionId`, `isV2TransactionId`, `isSolanaTransactionId`, `classifyTransactionId`, `isRawMlDsaJsonSignature`, `filterMixedSignatureRows`, and `rpcTransactionMatchesId`).
- `v2-wire.mjs` — Version-aware wire inspection (`isV2WireTransaction`, `inspectWireTransaction`, `inspectTrailingV2Signature`), packet-size enforcement (`validateTransactionPacketSize`: 1,232 B for legacy/v0, 8,192 B default for `0x82` v2 with 12,288 B override), and `v2TransactionConfig()` defaulting to a 10 MiB loaded-accounts-data limit.
- `address.mjs` — `classifySolanaAddress()` recognizing that off-curve addresses may be either PDAs or ML-DSA-44 wallets (`off-curve-pda-or-pq-wallet`).
- `spec.mjs` — Structured read-only specification exported to Senda's MCP tools.

### 4.2 Codebase Compatibility Fixes Applied

1. **Opaque Transaction IDs Across All Senda Guards:** Updated `tx-journal.mjs`, `confirmation-gate.mjs`, `verified-send-receipt.mjs`, `wallet-activity.ts`, `wallet-activity-core.mjs`, `wallet-chain-receipt-index.mjs`, `wallet-receipt-index.server.ts`, `wallet-ownership.server.ts`, `store-link.ts`, `grant.ts`, `agent-harness.server.ts`, and `services/senda-gateway/solana-pay-proof.mjs` to accept both 80–90 character base58 signatures and 64-character lowercase hex v2 IDs.
2. **PostgreSQL Migration (`migrations/0026_post_quantum_tx_ids.sql`):** Added a non-destructive migration (leaving applied migrations `0011` and `0012` untouched) relaxing the `signature` `CHECK` constraint on `wallet_chain_receipt` and `liquify_execution` to accept both legacy base58 (80–90 chars) and v2 lowercase hex (64 chars).
3. **Wire ID Derivation Guard (`src/lib/spl-instructions.mjs`):** `firstSignatureFromWire` now checks for the `0x82` v2 prefix and refuses to misread message bytes as a signature, directing callers to use the v2 SDK/RPC 64-character hex ID.
4. **Solana Pay Finality Proof (`services/senda-gateway/solana-pay-proof.mjs`):** Replaced `tx.transaction.signatures[0] !== signature` with `rpcTransactionMatchesId(tx, signature)` so v2 proofs verify cleanly without comparing the hex ID against raw JSON `signatures[0]`.
5. **Cross-Language Agent Bills:** Updated `src/lib/agent-rail/v1.ts` (TypeScript), `chain/python/senda/agent_bill.py` (Python), and `chain/senda-chain/src/agent_bill.rs` (Rust) to accept 64-character lowercase hex v2 IDs while keeping strict 64-byte base58 validation for legacy bills.
6. **Packet Size & Base64 Limits (`src/lib/ed25519-wallet.mjs`, `src/lib/dflow-prediction-sign.ts`):** Raised base64 input cap from 2,200 to 11,200 characters and delegated decoded byte checks to `validateTransactionPacketSize`, allowing the landed 4,108-byte (5,480 base64 char) ML-DSA-44 checkout while preserving the 1,232-byte cap on legacy/v0 transactions.
7. **RPC Readers Upgraded to Version 2:** Updated all 26 runtime RPC readers across `src/lib/*`, `services/senda-gateway/*`, `apps/senda-trade/*`, and `go/sendaagg/main.go` from `maxSupportedTransactionVersion: 0` (or `1`) to `2`.
8. **Agent MCP Surface:** Exposed `post_quantum_spec` on both `mcp/tools.mjs` (stdio MCP and `/api/agent`) and `/api/mcp` (`src/lib/agent-harness.server.ts`), allowing external agents to inspect Senda's v2 / ML-DSA-44 rules and classify transaction IDs without holding a wallet key.

---

## 5. Verification

- **Unit & Integration Suite (`scripts/post-quantum.test.mjs`):** 8/8 tests passing, directly exercising the four real Edgenet wire fixtures (`research/post-quantum/fixtures/*.b64`), trailing ML-DSA-44 scheme/bump inspection, `firstSignatureFromWire` v2 guard, mixed `getSignaturesForAddress` filtering, `rpcTransactionMatchesId`, PGlite execution of migrations `0011` + `0026` with both legacy and v2 IDs, `classifySolanaAddress`, `v2TransactionConfig`, and the MCP `post_quantum_spec` tool.
- **Regression Suite:** 44/44 affected existing tests passing; full `npm test` matches the exact clean `main` baseline with zero added failures; Python `chain/python` bill tests pass; `vite build` succeeds cleanly; `tsc --noEmit` introduces zero new errors.

---

## 6. What Remains Unverified

1. **On-chain `agent-treasury` execution:** The Anchor program uses standard `Signer` and `has_one = agent` checks with no curve check, so it is expected to work unchanged with ML-DSA-44 signers under v2. However, `agent-treasury` is not deployed on Edgenet and was not executed on-chain.
2. **Off-chain ML-DSA wallet login:** Senda intentionally retains Ed25519 verification for off-chain wallet login (`verifyWalletEd25519`) until Solana wallets standardize ML-DSA off-chain message signing.
3. **Third-party block explorer URLs:** Whether public explorers such as Solscan resolve 64-character hex v2 transaction IDs at `/tx/<id>` on mainnet once v2 activates has not yet been tested.
4. **Edgenet Memo reference account:** Edgenet's Memo program rejected Senda's extra read-only reference account with `missing required signature` for both legacy Ed25519 and ML-DSA-44 (not a post-quantum issue; left for separate investigation).
5. **Rust toolchain verification in this environment:** `chain/senda-chain/src/agent_bill.rs` was updated in lockstep with TypeScript and Python, though `cargo test` could not be run locally because no default Rust toolchain is configured on this host.

---

## 7. Artifact Index

- Native module: `src/lib/post-quantum/`
- Database migration: `migrations/0026_post_quantum_tx_ids.sql`
- Live Edgenet RPC snapshot: `research/post-quantum/edgenet-rpc-snapshot.json`
- Spike report & raw measurements: `research/post-quantum/results/`
- Real Edgenet wire fixtures: `research/post-quantum/fixtures/`
- Measurement scripts: `research/post-quantum/scripts/`
- Engineering readiness guide: `docs/post-quantum/SENDA_POST_QUANTUM_READINESS.md`
