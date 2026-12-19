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
