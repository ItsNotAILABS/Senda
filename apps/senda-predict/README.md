# Senda Predict
A standalone market desk for Senda. This module does not import or change Paper Arena, Coffer wallet custody, Senda’s existing trade routes, or any account ledger. Live is the default; Devnet Lab uses the same controls and layout with separate market identities and browser-local forecasts. Jupiter is an explicit production-source view, not a failover.

| Surface | Authority | Boundary |
| --- | --- | --- |
| Live | Kalshi production public market catalog and exact ticker detail | Public asks and settlement text. A click does not place an order; any execution remains in the venue's approved UI. |
| Jupiter | Official Prediction API, optional existing server-side `JUPITER_API_KEY` | Indicates source, legacy Kalshi buy-disabled, no transaction endpoint, only official venue handoff. |
| Devnet Lab | Existing Predict PM-AMM public Solana devnet adapter | No real money. Missing prices stay blank. Signing is not available in this module. |
| Forecasts | Device-local, keyed by network and market | Notes only, never positions, balances, signed intents or orders. |
| Share | Canonical readable URL, HTML social metadata, brand GIF | GIF/preview is not clickable inside the post; the page and optional embed are. |

Use `npm test`, `npm run build`, `npm start`. Deploy the `apps/senda-predict` directory as an independent Vercel project without changing Senda or Coffer production. `SENDA_PREDICT_ORIGIN` can set the canonical production alias. No migrations or dependency install are needed.

Routes: `/?market=KALSHI-TICKER`, `/?mode=jupiter&market=JUPITER-ID`, `/?mode=devnet&market=SOLANA-ADDRESS`. For a read-only host frame use `&embed=1`, sandbox `allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox` only from a different origin, and never grant payment or wallet access. Embeds hide local forecast persistence. Use fresh venue terms and eligibility requirements; no automatic funded orders or production eligibility claims.

## Same-screen trade review

The position planner uses whole contracts, exact micro-dollar arithmetic, and explicit fee inputs. It models cash used, remainder, settlement win/loss, and partial or full exit. Current quote lines blank on expiry; copying an ask into the planner creates a recorded scenario assumption rather than an executable quote.

For Kalshi, check the exact open market's public order book in the same screen. Entry depth comes from the opposing bid side; exit depth comes from the selected side's own bids. The bounded snapshot walks at most ten provider levels, expires 12 seconds after receipt or market close (whichever comes first), and never implies a guaranteed fill. Jupiter and Devnet Lab do not yet have a certified executable depth adapter here; no substitute book is fabricated. See [Kalshi order book](https://docs.kalshi.com/api-reference/market/get-market-orderbook) and [Jupiter Predict](https://docs.jup.ag/user-docs/trade/predict).

The workflow's next gate is real, eligible order execution inside Senda Predict, not an outbound trade CTA: approved provider integration for the deployment, venue/identity eligibility, server-verified fee-inclusive review tied to exact market, network, user, size and expiry, personal user confirmation, idempotent submission, verified partial/full fill updates, and position-linked reduce-only exit review. Existing Senda DFlow facilities are partner- and eligibility-gated; production public reads do not prove permission to trade. No order mutation, signature request or automatic exit added here. Keep devnet/funded markets and Paper Arena completely separate.

## Source-independent desk

The no-query home now features six original, non-financial Senda forecasts (Fed policy, CPI, jobs, GDP, oil and weather). Each has a fixed lock, independently verifiable resolution rule and official evidence link. Forecast choices are stored only in the current browser. These questions have no posted odds, resolution job, exchange, payout or money. The calculator remains hypothetical. Exact links stay on this same app; source and contract identities are not combined.

Four other lanes are independent:

| Lane | Implemented | Not implied |
| --- | --- | --- |
| Senda | Original questions and browser-local forecasts | Positions, payout or settled outcomes |
| Solana Devnet Lab | Existing PM-AMM market reads | Production trades or a verified wallet lifecycle |
| Polymarket Global | Direct Gamma binary catalog adapter (license-gated); separately labeled indicative values | CLOB order, U.S. eligibility or live execution |
| Jupiter | Catalog adapter for Polymarket-backed entries, not legacy Kalshi copies | A separate underlying exchange or U.S. execution route |
| Kalshi | Catalog plus public exact-market depth review (license-gated) | Customer authorization, an executable quote or a fill |

Set a server-side provider scope only after written authorization is checked:
`SENDA_PREDICT_KALSHI_SCOPES`, `SENDA_PREDICT_POLYMARKET_SCOPES`, and `SENDA_PREDICT_JUPITER_SCOPES`. Supported comma-separated values: `display`, `share`, `embed`, `export`. Without `display` all public venue reads and review routes are disabled. Deep-link metadata, framing and export are independently scoped; none turns on execution. Jupiter requires applicable upstream rights. No external feed is an automatic substitute for a disabled one. Existing mode-less Kalshi ticker URLs still resolve to the Kalshi lane, subject to the same gate.

## Solana-native market desk

The Solana Markets lane has an on-chain market directory (open, closed, resolved), shareable market pages, Phantom wallet review, wallet positions across markets, buy, manual partial exit, and claim review after a finalized outcome. The market card is another entrance, not another app. Embeds never request wallet signatures.

- The server checks the Solana Devnet genesis hash, exact PM-AMM program and fixed mock-USDC mint. It does not fall back to mainnet or switch to a third-party venue. This uses the existing SDK and Senda's existing Devnet deployment. No claim of verified sponsor mainnet identity.
- Review simulates the exact wallet/mint route, checks raw input/output deltas, and includes a minimum output, short expiry, and network fee/rent estimates. No quote or wallet signing prompt is produced if the RPC, assets, market or simulation cannot be verified. A curve mark is indicative only.
- Phantom signs only after a separate user click. The browser checks the instruction data and all expected account addresses; the server rebuilds the exact signed message and rejects a mismatch. The app never creates or stores keys or trades without the individual wallet confirmation.
- A signature is persisted before submission. If the response is ambiguous, the app retains the same signature instead of resubmitting. Receipt status uses finalized exact message and wallet-token deltas, not merely a transaction mentioning the program. Verified receipts are retained in the local browser. No automated exits or funded positions are implied.
- `SENDA_PREDICT_DEVNET_WRITE=false` disables quote and broadcast while leaving position and receipt inspection available. `SENDA_PREDICT_DEVNET_RPC` is an optional server-side Devnet endpoint. No provider credentials are exposed to the browser.

Do not claim buy/exit/claim is network-certified until a funded test wallet completes each in a verified browser and the resulting balances and signatures match. The deterministic tests use a local test signer and injected RPC responses for those paths; wallet/collateral/liquidity provisioning is not faked.
