# Senda MCP

`node mcp/server.mjs`

Stdio. Content-Length frames. The client entry is `.mcp.json` at the repo root.

`GET /api/agent` lists the same tools. `POST /api/agent` with `{ "name", "arguments" }` runs one. Neither path signs, and neither returns a signed transaction.

## Tool Groups (21 tools)

- **Desk & Policy:** `desk_map`, `rules`, `markets`, `baskets`, `spend_limits`, `clearing`
- **Market Data:** `list_prints`, `chain_tape`, `market_snapshot`
- **Quotes:** `quote_swap`, `quote_evm`
- **Wallet & Account Read:** `read_wallet`, `read_evm`, `wallet_account`
- **External Agent Trading & Paper Simulation:** `build_order_intent` (unsigned `senda.order-intent.v1` with wallet handoff; wallet signs, Senda never holds keys), `paper_simulate_order` (paper fill + risk/R:R math)
- **Research Posture:** `research_status` (reports configured vs unavailable research providers without exposing secrets)
- **Payments, Cover & Gifts:** `usdc_pay_link`, `cover_terms`, `gift_window`
- **Post-Quantum / Solana v2:** `post_quantum_spec` (read-only native post-quantum and Solana v2 transaction ID and ML-DSA-44 rules)

The server lists live PreStock prints, names the markets Jupiter or LI.FI can sign, quotes those markets, reads a public address, builds a USDC pay link, prices a cover, reports the clearing posture, and exposes Senda's native post-quantum / Solana v2 transaction ID and ML-DSA-44 rules via `post_quantum_spec`.

```bash
node --test mcp/tools.test.mjs mcp/external-trading.test.mjs
```
