# Senda Predict

Senda’s standalone event-market desk. The default is Senda’s original, non-financial forecasts. **Solana Markets · Devnet** reads the pinned PREDICT/Spark PM-AMM program on Solana and offers wallet-signed test-token buy, partial exit and claim review. This is not live real-money prediction trading, and it does not share accounts or custody with Paper Arena or Coffer.

- **Run:** Node 24, `npm ci`, `npm test`, `npm run build`, `npm start`. Deploy `apps/senda-predict` as its own Vercel project.
- **Open a market:** `/?mode=devnet&market=SOLANA-ADDRESS` for an exact on-chain question; `/?market=SENDA-ID` for an original forecast. Use `&embed=1` on a separate origin for a read-only iframe. Do not give embeds payment or wallet permissions.
- **Share:** Exact pages and their PNG use the same verified market address and title. Devnet art says **TEST TOKENS ONLY**. Preview sharing is a private review link; public social controls stay off until the production alias, exact page, and PNG have been verified anonymously and the deployment sets `SENDA_PREDICT_PUBLIC_SHARING=true` with its verified HTTPS `SENDA_PREDICT_ORIGIN`.
- **Portfolio:** Recent positions are joined to the browse directory; older positions in this browser’s saved receipts or pending orders are recovered separately. Use the exact market address on a fresh device. This is not a complete chain index.

## Same-screen trade review

The position planner uses whole contracts, exact micro-dollar arithmetic, and explicit fee inputs. It models cash used, remainder, settlement win/loss, and partial or full exit. Current quote lines blank on expiry; copying an ask into the planner creates a recorded scenario assumption rather than an executable quote.

For Kalshi, check the exact open market's public order book in the same screen. Entry depth comes from the opposing bid side; exit depth comes from the selected side's own bids. The bounded snapshot walks at most ten provider levels, expires 12 seconds after receipt or market close (whichever comes first), and never implies a guaranteed fill. Jupiter does not provide a certified execution path here. Devnet uses a separate PM-AMM path below, not a fabricated order book. See [Kalshi order book](https://docs.kalshi.com/api-reference/market/get-market-orderbook) and [Jupiter Predict](https://docs.jup.ag/user-docs/trade/predict).

The workflow's next gate is real, eligible order execution inside Senda Predict, not an outbound trade CTA: approved provider integration for the deployment, venue/identity eligibility, server-verified fee-inclusive review tied to exact market, network, user, size and expiry, personal user confirmation, idempotent submission, verified partial/full fill updates, and position-linked reduce-only exit review. Existing Senda DFlow facilities are partner- and eligibility-gated; production public reads do not prove permission to trade. No external venue mutation or automated exit is enabled. Keep devnet/funded markets and Paper Arena completely separate.

## Source-independent desk

The no-query home now features six original, non-financial Senda forecasts (Fed policy, CPI, jobs, GDP, oil and weather). Each has a fixed lock, independently verifiable resolution rule and official evidence link. Forecast choices are stored only in the current browser. These questions have no posted odds, resolution job, exchange, payout or money. The calculator remains hypothetical. Exact links stay on this same app; source and contract identities are not combined.

Four other lanes are independent:

| Lane | Implemented | Not implied |
| --- | --- | --- |
| Senda | Original questions and browser-local forecasts | Positions, payout or settled outcomes |
| Solana Devnet Lab | On-chain PM-AMM reads and test-token wallet review | Funded lifecycle certification or mainnet trades |
| Polymarket Global | Direct Gamma binary catalog adapter (license-gated); separately labeled indicative values | CLOB order, U.S. eligibility or live execution |
| Jupiter | Catalog adapter for Polymarket-backed entries, not legacy Kalshi copies | A separate underlying exchange or U.S. execution route |
| Kalshi | Catalog plus public exact-market depth review (license-gated) | Customer authorization, an executable quote or a fill |

Set a server-side provider scope only after written authorization is checked:
`SENDA_PREDICT_KALSHI_SCOPES`, `SENDA_PREDICT_POLYMARKET_SCOPES`, and `SENDA_PREDICT_JUPITER_SCOPES`. Supported comma-separated values: `display`, `share`, `embed`, `export`. Without `display` all public venue reads and review routes are disabled. Deep-link metadata, framing and export are independently scoped; none turns on execution. Jupiter requires applicable upstream rights. No external feed is an automatic substitute for a disabled one. Existing mode-less Kalshi ticker URLs still resolve to the Kalshi lane, subject to the same gate.

## Solana-native market desk

The Solana Markets lane has an on-chain market directory (open, closed, resolved), shareable market pages, Phantom wallet review, wallet positions across markets, buy, manual partial exit, and claim review after a finalized outcome. The market card is another entrance, not another app. Embeds never request wallet signatures.

- The server checks the Solana Devnet genesis hash, exact PM-AMM program and fixed mock-USDC mint. It does not fall back to mainnet or switch to a third-party venue. This uses the sponsor SDK and pinned Devnet program; the same program address on mainnet is not execution authorization.
- The unsigned, size-specific review uses the actual simulation token deltas, displays the simulation and wallet-balance slots, expected and minimum outputs, and blanks the quote on expiry or edits. Buy scenarios show the held-to-resolution payout and net collateral at the simulated fill and at the protected minimum; losing units pay zero. This follows the [pinned PM-AMM's one-collateral-unit winning redemption](https://predict-pm-amm.dev/). Network fees and token-account rent stay in Devnet SOL, not mUSDC P/L. Sell review shows proceeds, not profit without a known cost basis. No quote or wallet signing prompt is produced when the RPC, assets, market or simulation cannot be verified. A curve mark is not a quote.
- Phantom signs only after a separate user click. The browser checks the instruction data and all expected account addresses; the server rebuilds the exact signed message and rejects a mismatch. The app never creates or stores keys or trades without the individual wallet confirmation.
- A signature is persisted before submission. If the response is ambiguous, the app retains the same signature instead of resubmitting. A missing finalized transaction or an expired blockhash is not proof that a transaction never landed; even earlier browser records marked expired are treated as unresolved. Rechecking the same signature never signs or submits again. The browser only releases the pending guard after exact confirmed terms and finalized evidence have been saved. Receipt status uses finalized exact message and wallet-token deltas, not merely a transaction mentioning the program. Verified receipts are retained in the local browser. To recover on another browser, reconnect the same wallet, open the exact Devnet market, and paste the public transaction signature under **Verified order receipts**. The read-only lookup rebuilds the complete native transaction and verifies finalized wallet token deltas without signing or resubmitting. It never treats a missing transaction as a failed order. This checks public chain facts against a wallet address; it is not a wallet-ownership or session-authentication API. The receipt requires explicitly successful finalized status, exact six-decimal token amounts and legacy SPL token ownership; an omitted pre-token record means zero only for an ATA proven unfunded before creation. All three post-token records must be present. An incomplete/pruned RPC response remains pending or unverified; there is deliberately no timeout-based retry permission. This guard is browser-local, not shared across device/tab state, and cannot reconstruct overwritten or cleared history. See [Solana getTransaction](https://solana.com/docs/rpc/http/gettransaction) and [RPC token-balance fields](https://solana.com/docs/rpc/json-structures#token-balances). No automated exits or funded positions are implied.
- `SENDA_PREDICT_DEVNET_WRITE=false` disables quote and broadcast while leaving position and receipt inspection available. `SENDA_PREDICT_DEVNET_RPC` is an optional server-side Devnet endpoint. No provider credentials are exposed to the browser.

Do not claim buy/exit/claim is network-certified until a funded test wallet completes each in a verified browser and the resulting balances and signatures match. The deterministic tests use a local test signer and injected RPC responses for those paths; wallet/collateral/liquidity provisioning is not faked.

### Optional Chromium receipt regression

The normal local tests cover the actual standalone HTTP server and mounted wallet interface against injected, read-only fixture data. With Playwright and Chromium installed, run `SENDA_PREDICT_BROWSER_SMOKE=1 CHROMIUM_PATH=/path/to/chromium node --test tests/receipt-http.test.mjs` after the build. The fixture blocks external browser requests, never signs, and tests desktop and phone-sized receipt recovery controls. Physical wallet/device and live on-chain lifecycle are separate release gates.

### Outcome and settlement review

The scenario planner distinguishes conditional full payout, zero payout, and an optional alternative settlement amount. It uses exact integer micro-units and includes entered entry and exit fees; a blank fee is excluded, not zero. A partial exit retains only the remaining quantity for settlement. This is neither a probability forecast nor a venue quote. A source-provided Kalshi notional seeds the scenario; only finalized status with a timestamp and in-range settlement value establishes the reported per-side settlement. Polymarket catalog token identifiers must be distinct valid unsigned 256-bit integers and are mapped by explicit outcome order. They are catalog identifiers, not independently verified execution assets. Jupiter result labels are provider reports, not proof of claim eligibility. Split/alternative settlements must never be treated as certain $1/$0 outcomes.

The pinned native Devnet PM-AMM planner fixes the winning basis at one mUSDC test unit and losing basis at zero. Actual wallet review remains separate, using the unsigned simulated amount, minimum receipt and explicit SOL costs. Senda Originals are forecasts only. No claim or order path is added for external venues. Provider feed permissions are unchanged.

Reference contracts: [Kalshi Get Market](https://docs.kalshi.com/api-reference/market/get-market), [Polymarket Positions & Tokens](https://docs.polymarket.com/concepts/positions-tokens), [Polymarket RFQ market IDs](https://docs.polymarket.com/partners/rfq-trades), [Jupiter Predict FAQ](https://docs.jup.ag/user-docs/trade/predict/faq). Fixture evidence only; funded live/Devnet trading and redemption are not certified here.

Run `npm test` and `npm run build`. Optional actual local Chromium review: `SENDA_PREDICT_BROWSER_SMOKE=1 CHROMIUM_PATH=/path/to/chromium node --test --test-concurrency=1 tests/receipt-http.test.mjs tests/settlement-http.test.mjs`, with Playwright available. The HTTP fixture permits only synthetic provider reads, no outbound trading.
