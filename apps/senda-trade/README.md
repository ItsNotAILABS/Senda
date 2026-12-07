# SENDA Trade | desktop alpha
An independent MT5-inspired workstation for the Senda ecosystem. This isolated package is intentionally not part of Senda web's runtime or deployment. Extract the folder into its own repository when available.

## Run locally (Node 22+)
From this folder: npm install; npm test; npm run check; npm start.
Build on each target OS with npm run dist (Windows NSIS, macOS DMG, Linux AppImage). This is build configuration, not a released/signed installer. No lockfile or native packaging certification yet.

## Reality ledger
- PARTIAL: market watch invokes existing Senda read-only HTTP API, normalizes Jupiter/DefiLlama references and PreStocks token-or-mark references. No provider time guarantee; fetched time is not quote time. No synthetic fallback.
- PARTIAL: GeckoTerminal pool OHLCV uses explicit token mint and USD; no invented candle or volume. Single chart, no drawing tools yet. Provider limits apply.
- PARTIAL: quote ticket uses Senda quote_swap, validates pair/raw buy amount/slippage/offered status, expires after 20 seconds, and opens only the Jupiter pair URL in system browser. Amount, quote and wallet are NOT transferred. Sell dollar sizing is indicative. No in-app signing, order placement, confirmation, fill or position. User must independently inspect fresh quote.
- PARTIAL: public Solana address balance monitor uses Senda balances endpoint (SOL, USDC, CASH, USDT). Not authenticated ownership, complete portfolio or total NAV. The address is transmitted to Senda when explicitly requested.
- PARTIAL: optional local Ollama chat (user-installed service and model required), receives selected public market statistics and user question, no wallet data, no tools, no signing. Local endpoint is not proof that user-configured model cannot forward data. Model output is unverified; no automated trading. Do not enter secrets.
- PARTIAL: watchlist persists locally; session quote journal is ephemeral, not a ledger or execution receipt. Existing ecosystem lanes are explicitly external Senda links.
- NOT IMPLEMENTED: native wallet connection, perps/prediction order adapters, order lifecycle/reconciliation, portfolio PnL, multi-chart layouts, indicators/drawing tools, native strategy execution, autonomous EA runtime, durable execution receipts, authenticated synchronization, signing/notarization.

## Boundaries
Local packaged UI, custom protocol allowlist, CSP, sandbox, context isolation, no Node renderer access, restricted IPC, fixed provider endpoints, navigation and permission denial. Model receives no execution tools. A reference quote cannot authorize a trade. No seed or private key accepted. Separate venue-specific risk, margin, settlement, fees and eligibility checks are required before any native write. Never bypass Senda wallet authority or treat Jupiter handoff as execution.

## Next vertical slice
Implement wallet-owned session challenge + native secure signing bridge using an audited wallet integration, then pin fresh executable quotes, inspect/simulate transaction, obtain user approval, confirm/reconcile signature and persist wallet-bound receipts. Add actual per-venue capabilities only after their integration gates. Then multi-chart workstation, native indicators, paper backtest with historical provenance, and local governed agent runtime.

## Evidence and release gates
Repo code inspection: Senda mcp/tools.mjs, src/routes/api/agent.ts, src/lib/print.ts, src/lib/jup-sign.ts, AGENTS.md. External docs: https://www.electronjs.org/docs/latest/tutorial/security/ ; https://api.geckoterminal.com/docs/index.html ; https://docs.ollama.com/api/chat ; https://www.electron.build/v26/docs/ .
Run deterministic tests before packaging; test timeout, unavailable API, blocked quote, wallet and model failure; validate exact packaged binaries on Windows/macOS/Linux, inspect dependencies, sign/notarize, and obtain real read/transaction receipts before promoting. No mainnet write or live end-to-end check has been performed in this change.

## v0.2 research engine
The Strategy Lab uses the selected provider pool's completed, contiguous OHLCV. It rejects gaps rather than filling them. The long-only SMA rule decides at candle close and models execution at the next open with configurable per-side costs, allocation and a close-equity drawdown halt. Results are explicitly hypothetical and do not imply executable liquidity. An advisor evaluates the latest completed candle only, blocks stale history and has no execution authority. Both paths write local SHA-256 content-digested research receipts under Electron userData/research/research.jsonl; these are not chain transaction receipts, not signed, and not tamper-proof against an attacker who can rewrite the file. The UI shows the last 20 receipts; archive cap 16 MiB. No native wallet or agent scheduling/automatic execution has been enabled. Run npm test and npm run check before packaging. No live provider or packaged desktop certification is claimed for v0.2.
