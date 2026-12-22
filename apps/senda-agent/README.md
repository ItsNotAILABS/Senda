# Senda Agent — Standalone Web App

A standalone web workstation for Senda agents so users never need a terminal:
- **Main surface:** Agent conversation & live Senda MCP tool execution.
- **Right side (upper):** Trading interface (Paper Trade & Quote-Only Unsigned Order Intent modes; wallet signs, Senda never holds keys).
- **Right side (lower):** Always-on web research panel backed by real configured research services (or an explicit unavailable state when unconfigured — never fake headlines) plus live PreStocks/Jupiter/DefiLlama tape metrics.
- **External Agent MCP & Wallet Tools:** Reuses `../../mcp/tools.mjs` (20 tools) directly over both stdio (`node mcp/server.mjs`) and HTTP (`GET/POST /api/agent`).

## Run Locally

```bash
cd apps/senda-agent
npm start
# Opens on http://127.0.0.1:4173 (override with SENDA_AGENT_PORT)
```

## Test, Typecheck, and Build

```bash
cd apps/senda-agent
npm test
npm run typecheck
npm run build
```

## Optional Research Provider Environment Variables

- `PARRALAX_RESEARCH_ORIGIN` + `PARRALAX_RESEARCH_SERVICE_TOKEN` (32+ chars)
- `SENDA_EVENT_INTELLIGENCE_ORIGIN` + `SENDA_EVENT_INTELLIGENCE_TOKEN` (16+ chars)

When unset, the Web Research panel clearly reports those external research sources as unavailable rather than fabricating news.
