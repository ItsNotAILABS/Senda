# SENDA commercial financial infrastructure

All eight product families use POST /api/services and a scoped service key. No API signing authority is granted. Existing wallet-owned execution paths are unchanged.

| Family | Actions | Boundary |
| --- | --- | --- |
| Liquidity | markets.quote, cyber.compare, liquify.compare | Quote only |
| Wallet | wallet.balance | Finalized SOL balance; public address, not proof of ownership or provisioning |
| Payments | payments.usdc.request, payments.usdc.verify | Unsigned request; finalized direct SPL TransferChecked evidence with unique caller reference; not durable invoice credit |
| Global money | global.corridors, finance.calculate | Regional discovery and supplied-rate math, not executable FX or bank payout |
| Markets | events.markets, events.market, markets.paths | Provider reads; path registry devnet only |
| Treasury | treasury.allocate | Integer allocation arithmetic, not custody or balances |
| Compute | compute.releases | Configured manifest discovery, not paid execution |
| Risk | risk.exposure, parralax.research | Linear scenario and provider research, not liquidation model |

Server-only configuration: SENDA_FINTECH_SOLANA_RPC (trusted HTTPS mainnet RPC, verified genesis); SENDA_COMPUTE_ORIGIN (HTTPS portable runtime origin), SENDA_COMPUTE_PROGRAM (pinned program); SENDA_PATH_ORIGIN (HTTPS Services on Solana storefront), SENDA_PATH_PROGRAM (pinned devnet program). Other existing provider variables unchanged. No caller-selected origins. RPC evidence is not independent consensus verification. Payment verification checks exact signature, slot, successful transaction, readonly reference in the direct token instruction, USDC mint, decimals, recipient token balances and exact raw amount. Unsupported payment shapes do not match; do not use this as a general Solana Pay validator. Repeated calls return evidence, not financial credits. Merchant systems must maintain unique reference and signature claims transactionally, bind expected terms before accepting money, and handle exceptions. No KYC, bank issuance, remittance, autonomous signing, paid compute invocation or real financial execution is activated by these actions.

Use catalog.list to discover scopes, usage.current to read entitlements and the developer OpenAPI contract to generate clients. All new actions are subject to the existing database admission and audit. Production gates: isolated PostgreSQL tests, full build, live RPC and provider checks, wallet recovery certification, merchant ledger and provider contracts.

`compute.verify` checks configured artifact bytes against the expected release hash and WASM validation without executing; it does not attest chain registration. `markets.perps` reads CYBER's Hyperliquid reference order book for BTC/ETH/SOL with stale-data and depth checks. It is not a route to leveraged execution. See scripts/senda-fintech.test.mjs for fixture tests.


## Verification receipt

Commit 2571e37e11b55bada2e7f181a09f44680eea04e0: Node 22.16.0, `node --test scripts/senda-fintech.test.mjs` passed 6/6 on a local source mirror. Git blob hashes matched fintech.mjs (4e343d3dbe88086a2cdd39b3f851c40d1d618ddd), finance-contract.mjs (62b9c4d5adbe328f763d0802f5213cd4363cba20) and test source (aa5a6494381ec156c51507231e2c0c0a2ec8fa35). Fixture tests only. Registry, SDK and OpenAPI agree on 22 action names. Direct Git clone blocked by DNS; no full build, PostgreSQL test, RPC or provider certification. No deployment, funds or charges. Full repository probe unavailable on partial mirror.
