# Senda Post-Quantum Readiness (Solana v2 & ML-DSA-44)

Senda includes native support for Solana Version 2 transactions and post-quantum ML-DSA-44 readiness, informed by firsthand measurements against Solana Edgenet (`solana-core 5.0.0-alpha.2`, feature-set `1495167912`, genesis `wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk`) on December 22, 2026.

## Summary of Findings & Compatibility Changes

| Area | Legacy Assumption | Senda Fix |
|---|---|---|
| Transaction IDs | Base58 80–90 chars only | Opaque IDs accepting both 80–90 char base58 and 64-char lowercase hex v2 IDs (`src/lib/post-quantum/tx-id.mjs`) across receipts, journals, confirmation gates, activity, store links, grants, and harness |
| Postgres Schema | `CHECK (char_length(signature) BETWEEN 80 AND 90)` | New migration `migrations/0026_post_quantum_tx_ids.sql` relaxes `wallet_chain_receipt` and `liquify_execution` without editing applied migrations |
| Wire ID Derivation | `firstSignatureFromWire` read first 64 bytes | Guards `0x82` v2 wire prefix and refuses to derive a v2 ID from front bytes (`src/lib/spl-instructions.mjs`) |
| JSON `signatures[0]` | Assumed `signatures[0] === txId` | `rpcTransactionMatchesId` never compares a 64-char hex v2 ID to JSON `signatures[0]` (which is 88 chars for v2 Ed25519 and 5,099 chars for ML-DSA-44) |
| Mixed History | 80–90 char regex dropped v2 rows | All history filters accept both formats from `getSignaturesForAddress` |
| Agent Bills | Required 64-byte base58 decode | TypeScript (`src/lib/agent-rail/v1.ts`), Python (`chain/python/senda/agent_bill.py`), and Rust (`chain/senda-chain/src/agent_bill.rs`) accept 64-char lowercase hex v2 IDs alongside 64-byte base58 |
| Packet Size Limits | 1,232 bytes / 2,200 base64 chars | `decodeBase64` and `validateTransactionPacketSize` allow up to 8,192 bytes (11,200 base64 chars) for `0x82` v2 transactions while keeping legacy/v0 at 1,232 bytes; 12,288 bytes planned for Feb 2027 |
| RPC Version | `maxSupportedTransactionVersion: 0` | All 26 runtime RPC readers across TS, JS, and Go request `maxSupportedTransactionVersion: 2` |
| Loaded Accounts Data | Unset / 256 KiB failed ATA checkout | `v2TransactionConfig()` defaults to 10 MiB (`10,485,760` bytes) |
| Off-Curve Addresses | Treated as likely PDA | `classifySolanaAddress()` marks off-curve addresses as `off-curve-pda-or-pq-wallet` (`couldBePda` and `couldBeMlDsaWallet`) |
| Wallet Login | Ed25519 64-byte sig / 32-byte key | Kept as Ed25519 until Solana wallets standardize ML-DSA off-chain message signing |
| MCP Agent Access | No post-quantum spec tool | Added read-only `post_quantum_spec` to `mcp/tools.mjs` (`/api/agent` & stdio) and `/api/mcp` |

## Native Module

`src/lib/post-quantum/`:
- `edgenet-params.mjs` — Recorded Edgenet cluster metadata, v2 wire byte sizes, packet limits, roadmap, and measured Senda sizes.
- `tx-id.mjs` — `isLegacyTransactionId`, `isV2TransactionId`, `isSolanaTransactionId`, `classifyTransactionId`, `isRawMlDsaJsonSignature`, `filterMixedSignatureRows`, `rpcTransactionMatchesId`.
- `v2-wire.mjs` — `isV2WireTransaction`, `inspectWireTransaction`, `inspectTrailingV2Signature`, `validateTransactionPacketSize`, `v2TransactionConfig`.
- `address.mjs` — `classifySolanaAddress`.

## What Remains Unverified

- **On-chain `agent-treasury` execution**: uses standard Anchor `Signer` checks with no curve check, so it is expected to work unchanged with ML-DSA-44 signers under v2, but was not deployed or executed on Edgenet.
- **Public block explorer URLs**: whether Solscan resolves 64-character hex v2 IDs on mainnet once v2 ships is not yet verified.
- **Off-chain ML-DSA wallet login**: awaits Solana wallet adapter standardization for ML-DSA message signing.
- **Memo reference account on Edgenet**: Edgenet's Memo program rejected Senda's extra read-only reference account with "missing required signature" for both legacy Ed25519 and ML-DSA-44 (not a post-quantum issue).

## Full Research White Paper

See [SENDA_POST_QUANTUM_WHITEPAPER.md](./SENDA_POST_QUANTUM_WHITEPAPER.md) and [SENDA_POST_QUANTUM_WHITEPAPER.pdf](./SENDA_POST_QUANTUM_WHITEPAPER.pdf), plus the raw measurements in `research/post-quantum/`.
