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

## AI Model Behind the Agent Chat

The Agent Workspace can use a real language model on the server. It follows the
same server-only configuration pattern as `src/lib/utility-ai.ts`:

```text
SENDA_AGENT_AI_ENABLED=true
SENDA_AI_API_KEY=<secret on the app server>
SENDA_AI_MODEL=gpt-4.1-mini
```

- The model is **off by default**. It is connected only when `SENDA_AGENT_AI_ENABLED=true` and a server-side `SENDA_AI_API_KEY` is set.
- The key is read only by `server.mjs` / `model-engine.mjs`. It is never sent to the browser, never logged, and must never be committed.
- When connected, natural-language messages go to the model (OpenAI Responses API). The model may call the existing non-custodial MCP tools (read markets/wallets, quotes, paper simulation, unsigned order intents). `usdc_pay_link` and `gift_window` are not offered to the model. No tool can sign, hold keys, or place a real trade.
- Tool results are the source of prices. If a model reply contains a dollar figure that no tool result (or the user's own message) supports, the reply is withheld and the UI says so.
- Slash commands (`/tape`, `/quote`, `/paper`, ...) always use the deterministic command router.
- When the model is not connected, the command router answers and the UI shows **AI model: not connected**. If the provider fails, the UI says the model is unavailable. Senda never fakes a model reply.
- `GET /api/model` returns the key-free model status.
- `SENDA_AI_BASE_URL` is honored only for loopback addresses, for local mock-provider tests.

Conversation history (the last 12 messages) is sent with each turn so follow-up questions keep context.

## Run as a Separate Hosted Link

The build produces a self-contained folder, `apps/senda-agent/dist/`, that keeps
the repo layout (`apps/senda-agent/`, `mcp/tools.mjs`, `src/lib/*.mjs`, and the
logo assets). Copy that folder anywhere; it needs only Node 20+ and no `npm install`.

```bash
cd apps/senda-agent
npm run build
# upload apps/senda-agent/dist/ to the host, then on the host:
npm start          # runs node apps/senda-agent/server.mjs
```

Host settings:

| Setting | Value |
| --- | --- |
| Root directory | the copied `dist/` folder |
| Build command | none (already built) |
| Start command | `npm start` |
| Node | 20 or newer |

Port and host binding:

- Local default: `127.0.0.1:4173`.
- When the platform sets `PORT`, the server binds `0.0.0.0` on `PORT`.
- `SENDA_AGENT_PORT` overrides `PORT`; `SENDA_AGENT_HOST` overrides the bind host; `SENDA_AGENT_HOSTED=true` forces `0.0.0.0` without `PORT`.

This does not change the main Senda app, the root `vercel.json`, or its routes and deploy settings. Deploying this folder is a separate decision and is not done by this repository change.
