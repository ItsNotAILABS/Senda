# $SENDA — tokenomics release candidate 1

**Status: PARTIAL / source review.** No mint, distribution, liquidity, or sale has taken place.

## Design foundation

The implementation separates financial token issuance from non-monetary work-evidence scores. Evidence scores measure review priority; they do not represent financial value, equity, ownership or entitlement to tokens.

The older SENDA PR #82 proposed a 100 million token supply and a devnet mint rehearsal. It remains closed. This patch preserves the current existing launch desk and adds a SENDA-only proposal panel.

## Supply and distribution proposal

- Genesis maximum: 100,000,000 SENDA, 6 decimals (100,000,000,000,000 atomic units).
- Classic SPL token; revoke mint authority after exact issuance, no freeze authority. Burning can reduce supply; never inflate again.
- Community 35M, protocol treasury 25M, liquidity 15M, founding team 15M, builders and integrations 10M.
- 10M eligible at generation (2M community, 8M liquidity); the other 90M subject to planned time release. These are not actual circulating balances. Treasury and liquidity holdings may not circulate even when unlocked.
- Remaining allocations accrue linearly from generation, become eligible at each cliff (catch-up), then every 30 days through the named end period. Team and treasury cliff 12 months / end 48; builders 3 / 36; community 1 / 48; liquidity 1 / 12. Integer rounding stays in locked balance until each tranche becomes due. See generated plan JSON.
- Treasury custody and distribution accounts (including vesting contract and program IDs) must be independently verified before issuance. A single-wallet rehearsal cannot certify a treasury or vesting contract. Verify actual accounts and finalized transaction history to report circulation.

## Product economics

Keep SOL for chain gas, and USDC for trading, settlement, and basic payments. The proposal makes SENDA optional for service access and discounts and allows transparent treasury-funded community and builder grants. No requirement to pay with SENDA to use current trading. No automatic buyback, redemption, staking yield, equity claim, token price, or price support promise. No sale/listing mechanism is implied by the liquidity reserve. Funding a pool requires separate approved pair/assets, capital, and venue verification.

Work rewards: (1) verified service receipt / independently reviewed release artifact, (2) evidence score and bounded review budget, (3) independent human approval and available vested treasury allocation, (4) explicit recipient and asset checks, (5) authorized payment instruction and final reconciliation. This patch implements step 2 as non-monetary review priority, not a reward entitlement or transaction. It rejects duplicate evidence and tampered receipt chains. An authenticated append-only, concurrency-safe store with reviewer permissions and anti-sybil checks is required before disbursing anything. A hash chain alone does not authenticate an issuer or prove a completed task.

## Test and issuance procedure

See [native treasury and issuance operations](../chain/treasury/README.md). The prior single-wallet rehearsal is not included in this candidate. All proposed 100M issue directly into program escrow in an atomic transaction. The operator includes metadata, immutable program and multisig verification, unsigned review journals and exact-message finality. No signing or submission is available in the operator.

```
node --test scripts/senda-tokenomics.test.mjs
cd chain/treasury/operator && npm ci && npm test
cargo test --locked --manifest-path ../Cargo.toml
```

## Release gates

12 focused economics/client tests and three native Rust tests passed in the review workspace. The latest full app build and typecheck have not been certified on this candidate. SBF compile/validator lifecycle, funded authorized devnet certification, approved public addresses, metadata, independent audit and legal review are required before mainnet. The token is not issued; the public launch panel is a proposal, not a circulation read.
