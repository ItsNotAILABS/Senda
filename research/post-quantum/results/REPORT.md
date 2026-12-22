# Senda x Solana Edgenet ML-DSA spike

Run: Tue Dec 22, 2026, about 4:42–5:40 PM CT. Bounded spike; nothing in the Senda repos was changed, nothing was deployed to mainnet or devnet, and no real SOL was spent. Only Edgenet test funds from the Edgenet RPC airdrop were used, with throwaway keys that were never saved.

Senda source read: /workspace/senda-recovery/github (newest local copy, Dec 10, 2026), /workspace/senda-agent-payments/gateway, /workspace/senda-agent-payments/contract/agent-treasury, /workspace/senda-agent-payments/senda-api-expansion.

## 1. Cluster

- RPC https://edgenet.solana.com: getHealth = ok, getVersion = solana-core **5.0.0-alpha.2** (feature-set 1495167912), genesis wnK3YuJPu95kQmNkCsSNZVphQBANPDxqXVrwBQndFWk.
- requestAirdrop works on the RPC, including to an ML-DSA-44 address (1 SOL each).
- SDK: @solana/kit 8.7.0-experimental-20261222145545 plus @noble/post-quantum 0.8.1 for ML-DSA-44.

## 2. What was measured firsthand

Serialized sizes come from the experimental SDK. "Landed" means the transaction was sent to Edgenet, finalized with err = null, and read back with getTransaction (base64, maxSupportedTransactionVersion 2). The byte length read back from the chain matched the locally serialized length every time.

Wire format seen on chain: a v2 transaction starts with version byte 0x82, then the message, and the typed signatures come **after** the message. The ML-DSA-44 typed signature on chain starts with scheme byte 0x01 and bump 0xfe (254), followed by the 1,312-byte public key and the 2,420-byte signature, for 3,734 bytes total. A v2 Ed25519 typed signature is 0x00 plus 64 bytes, for 65 bytes. So one ML-DSA-44 signer adds exactly **3,669 bytes** over a v2 Ed25519 signer.

### Landed on Edgenet

| Shape | Variant | Bytes on chain | Status | Transaction ID |
|---|---|---:|---|---|
| SOL transfer | legacy + Ed25519 | 215 | finalized, ok | [4M92j9KV…Av](https://explorer.solana.com/tx/4M92j9KVYtKt8EyFvQdNRd3mYgBULnxp7FwRZpVhgAyuyzxwXhtGa5U27sEPq3UTMsRkcYMbYFyzzTTA3p7YaeAv?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| SOL transfer | v2 + Ed25519 | 229 | finalized, ok | [e7e450fb…b5](https://explorer.solana.com/tx/e7e450fbe650aded9a84170070769dcbbfc40f98698c710840a296ddf51412b5?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| SOL transfer | v2 + ML-DSA-44 | 3,898 | finalized, ok | [0e342b58…03](https://explorer.solana.com/tx/0e342b58ac85ea4bcafc250d9d62432d8ba86260cff585bece2f3f37d3022103?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| Senda USDC checkout (priority fee + TransferChecked + memo), test mint | legacy + Ed25519 | 423 | finalized, ok | [2aUAt1jb…a](https://explorer.solana.com/tx/2aUAt1jRbhVxGgYSRhmofAvTrB6E4DVRmXoVm3TqdmUg1TFQqVW4w6etPFTvxprKwgYpLgDfHAzihxzca5yCnz4a?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| Senda USDC checkout, test mint | v2 + Ed25519 | 439 | finalized, ok | [4775f28d…38](https://explorer.solana.com/tx/4775f28deb11d39d51c34c3f1b07e2b3f98abe198472db4d74f878e1ba125b38?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| Senda USDC checkout, test mint | v2 + ML-DSA-44 | 4,108 | finalized, ok | [5f2cd291…dc](https://explorer.solana.com/tx/5f2cd2917fcbff4177e1970cf04a92125f3ec9ca4cdccc0016154022ed56c2dc?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |
| Senda USDC checkout + create destination token account, test mint | v2 + ML-DSA-44 | 4,215 | finalized, ok | [3b89e077…f4](https://explorer.solana.com/tx/3b89e077c48149a24932bcd2c158295c1c3db0c2eb96361b606737dbacb417f4?cluster=custom&customUrl=https%3A%2F%2Fedgenet.solana.com) |

Notes on the landed checkouts:
- Edgenet has no USDC mint, so a local 6-decimal test mint stood in for it. The instruction layout is the same.
- The landed checkouts carry the memo text but not Senda's extra read-only reference account on the memo instruction. On Edgenet the MemoSq… program rejected that account with "missing required signature", and it did so for legacy Ed25519 as well as for ML-DSA-44, so this is not a post-quantum issue. It was not investigated further. The full Senda shape with that account is in the computed table below; it is 33 bytes larger.
- The checkout that creates the destination token account first failed with MaxLoadedAccountsDataSizeExceeded when the v2 loaded-accounts-data limit was set to 256 KiB. It landed once the limit was raised to 10 MiB. v2 carries this limit inside the message, so Senda's builders will have to set it high enough.

### Computed only (serialized with the experimental SDK, not landed)

The full Senda shapes, including the memo reference account. The treasury spend_to uses the account list and 56-byte data from gateway/chain-client-v3.mjs. It could not land because the agent-treasury program is not deployed on Edgenet (simulation: ProgramAccountNotFound). Deploying it was outside this spike.

| Senda shape | Legacy + Ed25519 (today) | v2 + Ed25519 | v2 + ML-DSA-44 | Fits 1,232 | Fits 4,096 | Fits 8,192 | Fits 12,288 | Room left at 8,192 |
|---|---:|---:|---:|---|---|---|---|---:|
| SOL transfer | 215 | 229 | 3,898 | NO | yes | yes | yes | 4,294 |
| USDC checkout (priority fee + TransferChecked + memo + reference) | 456 | 472 | 4,141 | NO | **NO** | yes | yes | 4,051 |
| USDC checkout + new destination token account | 562 | 579 | 4,248 | NO | **NO** | yes | yes | 3,944 |
| USDC checkout + new token account + desk fee | 611 | 629 | 4,298 | NO | **NO** | yes | yes | 3,894 |
| USDC batch, 2 payments, existing token accounts | 372 | 388 | 4,057 | NO | yes | yes | yes | 4,135 |
| USDC batch, 2 payments, new token accounts | 520 | 538 | 4,207 | NO | **NO** | yes | yes | 3,985 |
| USDC batch, 6 payments (Senda's max), existing token accounts | 568 | 588 | 4,257 | NO | **NO** | yes | yes | 3,935 |
| USDC batch, 6 payments, new token accounts | 884 | 910 | 4,579 | NO | **NO** | yes | yes | 3,613 |
| x402 exact USDC (priority fee + TransferChecked) | 323 | 338 | 4,007 | NO | yes | yes | yes | 4,185 |
| Agent treasury v3 spend_to | 424 | 438 | 4,107 | NO | **NO** | yes | yes | 4,085 |
| Sponsored SOL transfer (ML-DSA-44 fee payer + Ed25519 sender) | – | – | 3,995 | NO | yes | yes | yes | 4,197 |

Takeaways:
- Every ML-DSA-44 Senda transaction is over today's 1,232-byte packet limit. The smallest one measured is 3,898 bytes.
- Under a 4,096-byte limit, a single ML-DSA-44 signer leaves 362 bytes for the message. Senda's SOL transfer (message 164 bytes), x402 exact payment (272), and 2-payment batch with existing token accounts (322) fit. The USDC checkout (407), the treasury spend_to (373), and every larger batch do not. So Senda's payment paths need the 8 KB limit, which matches the public plan of 8 KB in January before ML-DSA in February.
- At 8,192 bytes every measured Senda shape fits, with 3,613 to 4,294 bytes to spare. A second ML-DSA-44 signer adds 3,734 bytes. The 6-payment batch with new token accounts (4,579) would then reach 8,313 and **not fit in 8 KB**, but it would fit in 12 KB. A checkout with an ML-DSA-44 fee sponsor plus the ML-DSA-44 payer would be about 7,875 bytes and would fit in 8 KB with about 300 bytes to spare.
- Fees: the landed ML-DSA-44 SOL transfer paid 5,000 lamports, the same as v2 Ed25519. The legacy Ed25519 checkout paid 5,403 because of its priority fee.

## 3. Where Senda assumes Ed25519

Paths are relative to /workspace/senda-recovery/github unless they start with /workspace.

**Transaction ID = first signature, 64 bytes, base58, 80–90 characters**
- src/lib/spl-instructions.mjs:45-60: "The transaction id of a signed wire transaction is its first signature." It reads 64 bytes after the signature count: "const sig = wire.subarray(offset, offset + 64)". Called from src/lib/phantom.ts:213 to journal the signature before broadcast. A v2 transaction starts with 0x82 and keeps its signatures at the end, so this would read the wrong bytes.
- Base58, 80–90 character checks that a 64-character hex v2 ID fails: src/lib/tx-journal.mjs:5, src/lib/confirmation-gate.mjs:3, src/lib/verified-send-receipt.mjs:7, src/lib/wallet-activity.ts:7, src/lib/wallet-activity-core.mjs:2, src/lib/wallet-chain-receipt-index.mjs:4, src/lib/wallet-receipt-index.server.ts:26, src/lib/store-link.ts:80 (all /^[1-9A-HJ-NP-Za-km-z]{80,90}$/).
- Database: migrations/0011_wallet_chain_receipt.sql:6: "signature TEXT NOT NULL CHECK (char_length(signature) BETWEEN 80 AND 90)". The same table only allows network IN ('mainnet-beta','devnet').
- integrations/parralax-treasury/treasury-intent.mjs:33: machine-payment receipt requires "input.txSignature.length<64||input.txSignature.length>100". A 64-character hex ID passes. The 5,099-character base58 ML-DSA signature that Edgenet returns in json signatures[0] does not.
- src/lib/agent-harness.server.ts:775: /^[1-9A-HJ-NP-Za-km-z]{64,128}$/. The hex ID fails this.
- Bills: src/lib/agent-rail/v1.ts:87 "address(transaction, 64, "The signature is not a Solana signature.")", chain/python/senda/agent_bill.py:78 "_field(transaction, 64, "signature")", chain/senda-chain/src/agent_bill.rs:112 "field(transaction, 64)". All three require the field to decode to exactly 64 bytes. A hex ID does not.

**Packet size 1,232 bytes and base64 length**
- src/lib/ed25519-wallet.mjs:35-38: decodeBase64 rejects base64 longer than 2,200 characters ("value.length>2200") and decoded size "if(result.length>1232||result.length<64)". The landed 3,898-byte ML-DSA SOL transfer is 5,200 base64 characters, and the 4,108-byte checkout is 5,480. Both fail both checks. Used by src/lib/dflow-prediction-sign.ts:60-61, which also says "outside Solana packet-size limits".
- src/lib/solana-pay.ts:388: "Six payments fit in one signature." This batch cap comes from the packet size.

**Readers pinned to transaction version 0**
- maxSupportedTransactionVersion: 0 in src/lib/agent-rail/settle.ts:122 (x402 settlement proof), src/lib/solana-pay.ts:64, src/lib/tx-tape.ts:183, src/lib/clearing-desk.ts:267, src/lib/fill-cost.ts:40, src/lib/store-link.ts:95, src/lib/phantom.ts:511, src/lib/wallet-activity.ts:105. On Edgenet, reading a landed v2 transaction with maxSupportedTransactionVersion 0 failed with "Transaction version (2) is not supported by the requesting client… maxSupportedTransactionVersion: 2". Legacy transactions still read fine.
- Senda builds with @solana/web3.js ^1.99.0 and legacy Transaction objects (for example src/lib/solana-pay.ts:246 and gateway/x402-gateway.mjs:249 "new Transaction().add(prep.instruction)"). v2 needs a v2-capable SDK.

**Wallet-signature checks (off-chain message signing, not transactions)**
- src/lib/ed25519-wallet.mjs:23-27: verifyWalletEd25519 requires "signature.length!==64" and "pubkey.length!==32", then crypto.subtle.verify("Ed25519").
- src/lib/receive-account-auth.mjs:27: "raw.length !== 64 || … ownerKeyBytes.length !== 32".
- src/lib/wallet-security.ts:36: "bytes.length !== 64".
- src/components/account-details.tsx:76 and src/lib/phantom-prediction-sign.ts:34: "signature.length!==64".
- These stay Ed25519 as long as the wallet signs in with an Ed25519 key. A user whose wallet moves to an ML-DSA-44 key could not pass them. SIMD-0759 covers transactions; how wallets sign login messages with ML-DSA keys is a separate question.

**Off-curve / address = public key**
- /workspace/senda-agent-payments/senda-api-expansion/server.mjs:191-198, senda_solana_validate_address: "onCurve … likelyPda: !onCurve". Every ML-DSA-44 wallet address is off-curve by design, so it would be reported as "likelyPda".
- src/routes/solana/edges.tsx:172 rejects derived addresses that are on the curve, and src/routes/solana/things.tsx:94 only uses off-curve derived addresses. These check PDAs that Senda derives itself, not user wallets, so they are not a conflict. They are listed only because they reason about curve membership.
- The agent-treasury program checks signers with Anchor Signer and has_one = agent (/workspace/senda-agent-payments/contract/agent-treasury/programs/*/src/lib.rs, SpendTo). It has no on-curve check, so an ML-DSA-44 agent should work as a signer once the transaction is v2. This was not tested on chain because the program is not deployed on Edgenet.

**Explorer links**
- Many components link to https://solscan.io/tx/<signature>. Whether those explorers resolve 64-character hex v2 IDs on mainnet is unknown.

## 4. What Edgenet showed about transaction IDs (read path)

- sendTransaction returned a 64-character hex ID for both v2 transactions, the Ed25519 one and the ML-DSA-44 one. getSignaturesForAddress for the fee payer also returned 64-character hex IDs for v2 transactions and 88-character base58 signatures for legacy ones. So even a v2 transaction signed only with Ed25519 gets a hex ID.
- With encoding json, transaction.signatures[0] still holds the raw signature in base58: 88 characters for v2 Ed25519, and **5,099 characters** for ML-DSA-44.
- Looking up a v2 Ed25519 transaction by that raw signatures[0] returned null from getSignatureStatuses and getTransaction. Looking up the ML-DSA-44 one by its raw signatures[0] returned "Invalid param: WrongSize". Only the hex ID works for v2.

## 5. New versus the public spec

Already in the spec, and confirmed here: 3,734-byte ML-DSA-44 typed signature, 65-byte v2 Ed25519 typed signature, 0x82 version byte, 8,192-byte limit on Edgenet, 64-hex-character IDs, the need for maxSupportedTransactionVersion 2, the same 5,000-lamport fee per signature, and ML-DSA-44 addresses being off-curve.

New or Senda-specific, found firsthand:
1. Real Senda sizes. Checkout is 4,141–4,298 bytes, treasury spend_to 4,107, the 6-payment batch 4,257–4,579, and x402 exact 4,007. Under 4,096 only the SOL transfer, x402 exact, and the smallest batch fit. Every Senda shape fits in 8,192 with one ML-DSA-44 signer.
2. Two ML-DSA-44 signers push Senda's largest batch past 8 KB (about 8,313 bytes). 12 KB covers it.
3. Edgenet's json encoding still returns the raw signature in signatures[0], 5,099 base58 characters for ML-DSA-44, and lookups by that value fail. Any Senda reader that takes signatures[0] from json instead of the ID it queried with will break.
4. getSignaturesForAddress mixes formats: hex IDs for v2 and base58 for legacy, in the same list. Senda's 80–90 character base58 filters would silently drop the v2 rows.
5. Senda-specific blockers that the spec does not know about: the DB CHECK of 80–90 characters, the 2,200-character base64 and 1,232-byte decode caps, firstSignatureFromWire reading 64 bytes at the front, the bill fields that must decode to exactly 64 bytes, eight readers pinned to maxSupportedTransactionVersion 0, and validate_address labeling off-curve addresses "likelyPda".
6. v2 needs an explicit loaded-accounts-data-size limit. A Senda checkout that creates the destination token account exceeded a 256 KiB setting on Edgenet.

## 6. What the February design should account for

- Build payments as v2 with the experimental or released v2 SDK. Set compute-unit and loaded-accounts-data limits explicitly.
- Plan for 8 KB. Keep one ML-DSA-44 signer per transaction where possible. Treat a second ML-DSA-44 signer (sponsor plus payer, or multisig) as needing 12 KB for the largest batches.
- Make transaction IDs opaque strings. Accept both 80–90 character base58 and 64 character lowercase hex, and key storage, receipts, bills, and the journal on that. Migrate the wallet_chain_receipt CHECK constraint.
- Stop deriving the ID from the first signature in the wire bytes. Use the SDK's transaction ID, and parse v2 with signatures at the end.
- Raise or remove the 1,232-byte and 2,200-character caps for v2, and revisit the "six payments fit" batch cap.
- Request maxSupportedTransactionVersion 2 on every getTransaction, getBlock, and subscription.
- Treat off-curve addresses as possible wallets, not only PDAs.
- Keep Ed25519 wallet login checks until wallets define ML-DSA message signing.
- Programs: the treasury's Signer checks should not need changes, but this is unverified on chain.

## Files

- spike.mjs: builds all shapes, measures sizes, lands the SOL transfers.
- land-checkout.mjs: creates the test mint and lands the checkout shapes.
- sizes.json, landed.json, landed-checkout.json: raw results.
