# Senda MCP

`node mcp/server.mjs`

Stdio. Content-Length frames. The client entry is `.mcp.json` at the repo root.

`GET /api/agent` lists the same tools. `POST /api/agent` with `{ "name", "arguments" }` runs one. Neither path signs, and neither returns a transaction.

The server lists live PreStock prints, names the markets Jupiter or LI.FI can sign, quotes those markets, reads a public address, builds a USDC pay link, prices a cover, reports the clearing posture, and exposes Senda's native post-quantum / Solana v2 transaction ID and ML-DSA-44 rules via `post_quantum_spec`.

```bash
node --test mcp/tools.test.mjs
```
