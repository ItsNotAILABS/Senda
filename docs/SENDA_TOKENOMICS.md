# $SENDA — tokenomics release candidate 1

**Status: PARTIAL / proposal.** No mint, distribution, liquidity, or sale has taken place.

## Design foundation

The implementation separates financial token issuance from non-monetary work-evidence scores. Evidence scores measure review priority; they do not represent financial value, equity, ownership or entitlement to tokens.

The older SENDA PR #82 proposed a 100 million token supply and a devnet mint rehearsal. It remains closed. This patch preserves the current existing launch desk and adds a SENDA-only proposal panel.

## Supply and distribution proposal

- Genesis maximum: 100,000,000 SENDA, 6 decimals (100,000,000,000,000 atomic units).
- Classic SPL token; revoke mint authority after exact issuance, no freeze authority. Burning can reduce supply; never inflate again.
- Community 35M, protocol treasury 25M, liquidity 15M, founding team 15M, builders and integrations 10M.
- 10M eligible at generation (2M community, 8M liquidity); the other 90M subject to planned time release. These are not actual circulating balances. Treasury and liquidity holdings may not circulate even when unlocked.
- Remaining allocations accrue linearly from generation, become eligible at each cliff (catch-up), then monthly through the named end month. Team and treasury cliff 12 months / end 48; builders 3 / 36; community 1 / 48; liquidity 1 / 12. Integer rounding stays in locked balance until each tranche becomes due. See generated plan JSON.
- Treasury custody and distribution accounts (including vesting contract and program IDs) must be independently verified before issuance. A single-wallet rehearsal cannot certify a treasury or vesting contract. Verify actual accounts and finalized transaction history to report circulation.

## Product economics

Keep SOL for chain gas, and USDC for trading, settlement, and basic payments. The proposal makes SENDA optional for service access and discounts and allows transparent treasury-funded community and builder grants. No requirement to pay with SENDA to use current trading. No automatic buyback, redemption, staking yield, equity claim, token price, or price support promise. No sale/listing mechanism is implied by the liquidity reserve. Funding a pool requires separate approved pair/assets, capital, and venue verification.

Work rewards: (1) verified service receipt / independently reviewed release artifact, (2) evidence score and bounded review budget, (3) independent human approval and available vested treasury allocation, (4) explicit recipient and asset checks, (5) authorized payment instruction and final reconciliation. This patch implements step 2 as non-monetary review priority, not a reward entitlement or transaction. It rejects duplicate evidence and tampered receipt chains. An authenticated append-only, concurrency-safe store with reviewer permissions and anti-sybil checks is required before disbursing anything. A hash chain alone does not authenticate an issuer or prove a completed task.

## Test and issuance procedure

From canonical repository with its dependencies:
```
node --test scripts/senda-tokenomics.test.mjs scripts/senda-issuance.test.mjs
node scripts/plan-senda-token.mjs
npm run typecheck
npm run build:dev
```

The planner is deterministic and read-only. The devnet operator script builds a real standard SPL transaction with exact proposed supply, simulation, explicit dedicated keypair, cluster/genesis check, mint and ATA creation, checked mint, and atomic mint-authority revocation. It writes an exclusive fsynced pending journal before submission and verifies final signature, supply, account balance, and authorities before emitting a finalized receipt.

```
SENDA_DEVNET_KEYPAIR=/secure/devnet-keypair.json node scripts/issue-senda-devnet.mjs RECIPIENT_WALLET NEW_JOURNAL_PATH REHEARSE-SENDA-DEVNET
```

Fund only a dedicated test signer. Do not use a production key. Never rerun with a new journal on unknown outcome; first query recorded signature and mint on devnet. A successful rehearsal is an unnamed mint because metadata remains unpublished. No mainnet write path is included. Do not run without authorization.

## Release gates

- Deterministic tests: 9 passing locally (7 economics/proof, 2 actual SPL instruction construction and signing).
- Canonical clone verified at 1e86e8d0bd27a82f2506d750bc6f6b1d752f1f2e; npm ci passed. New panel/declarations pass isolated TypeScript check. Full app typecheck fails in untouched src/components/vault-tab.tsx (invalid JSX); build:dev fails on untouched Cyber DEX compareCyberRoutes missing export. These must be repaired and full checks rerun before merge.
- Supply calculation and schedule: verified offline. Planned, not on-chain.
- Devnet mint: script syntax and installed SPL/Web3 instruction construction verified; no funded transaction, live RPC submission, metadata or vesting certification.
- Mainnet issuance: not executed. Confirm which issuer, ticker rights, token rights, approved transfer/disclosure policies, treasury custody, vesting, metadata, launch date; obtain security and legal review before irreversible issuance/sale.
