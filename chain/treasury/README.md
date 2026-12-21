# SENDA treasury and fixed issuance — review candidate

**PARTIAL:** compiled native host program and tested transaction builders; no SBF deployment, no mint, no actual balances or liquidity. This supersedes the single-wallet PR #99 rehearsal. The operator never loads keys or sends transactions.

All 100M tokens (six decimal places) mint into the program's canonical SPL ATA in one transaction: create mint, immutable Metaplex metadata, mint exact supply, revoke mint authority, initialize campaign. The program checks exact supply, no freeze/mint authority, an undelegated fully funded escrow, all five beneficiary addresses distinct, and an initialized classic SPL multisig (at least two unique signers) for treasury. The campaign address is derived from `senda-vesting-v1` and the mint. There is no cancel, clawback, admin, recipient change, acceleration or sweep. Only time-eligible tokens can leave escrow, to the pinned canonical ATA. 30-day periods and exact atomic rounding, catch-up at cliff. Nothing claimable before genesis; 10M eligible at genesis, remaining 90M time locked. Each pool has a single beneficiary; subsequent sub-distributions are not enforced by this contract. Unsolicited escrow donations cannot be swept.

The program state is 248 bytes: `SENDAV01`[8], mint[32], genesis i64 LE[8], five beneficiary keys[160], five cumulative released u64 LE[40]. Opcode 0 + genesis initializes; opcode 1 + allocation index releases vested units. Technical implementation must be independently audited and tested in a local SBF validator + funded devnet rehearsal before mainnet.

## Approved manifest

Keep outside the repository; example placeholders are deliberately invalid. Provide only public keys (no secrets):

```json
{
  "network":"devnet", "programId":"<deployed immutable program>", "programDataSha256":"<approved hash of finalized ProgramData bytes after offset 45>",
  "payer":"<fee payer>", "mint":"<new mint>", "genesisUnix":0, "metadataUri":"<immutable content-addressed HTTPS metadata>",
  "treasuryThreshold":2, "treasurySigners":["<public signer 1>","<public signer 2>","<public signer 3>"],
  "beneficiaries":{"community":"<wallet>","treasury":"<SPL multisig>","liquidity":"<wallet>","team":"<wallet>","builders":"<wallet>"}
}
```

2-of-3 is illustrative, not approved. Classic SPL multisig membership cannot be changed in place; ensure signer recovery before funding. Verify immutable metadata content and ticker/rights, legal review, security and custody. No off-chain URI immutability is guaranteed by immutable on-chain metadata.

## Operations

`cargo test --locked --manifest-path chain/treasury/Cargo.toml` (native host tests, not SBF). `cargo build-sbf --manifest-path chain/treasury/Cargo.toml -- --locked` with a compatible SBF toolchain, then audit and run local validation. Only after authorized deployment, confirm immutable program and approved bytecode hash. Irreversibility of upgrade revocation is a separate explicit gate.

```
cd chain/treasury/operator
npm ci
npm test
SENDA_LAUNCH_RPC=... node cli.mjs treasury /secure/manifest.json /secure/treasury-review.json
SENDA_LAUNCH_RPC=... node cli.mjs launch /secure/manifest.json /secure/launch-review.json
SENDA_LAUNCH_RPC=... node cli.mjs verify /secure/manifest.json /secure/launch-final.json /secure/launch-review.json SIGNATURE
SENDA_LAUNCH_RPC=... node cli.mjs claim /secure/manifest.json /secure/claim-review.json 1
SENDA_LAUNCH_RPC=... node cli.mjs spend /secure/manifest.json /secure/spend-review.json /secure/spend.json
```

Treasury creation needs external payer and new multisig-account signatures; launch needs external payer and new mint-account signatures. Claim is a permissionless fee-sponsored release only to an approved beneficiary's ATA; spend requires external signatures from the approved treasury quorum and request `{ "recipient": "...", "amountAtoms": "...", "approvers": ["...", "..."] }`. Each command creates an exclusive fsynced unsigned review file and simulates the instructions; it does not submit. Always verify exact transaction message hash, network, addresses, amounts, expiry, and actual program bytes independently before signing. `verify` accepts treasury, launch, claim or spend review and separately checks the successful finalized exact message and finalized chain state. Never start another mint after an unknown result; reconcile original signature. No claim can occur before chain time eligibility. No price, liquidity, sale or public offering implied.
