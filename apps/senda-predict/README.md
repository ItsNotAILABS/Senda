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
