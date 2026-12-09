# Senda Service Hub — Private API, SDK, CLI

**Implementation status:** Source integrated in Senda, deployment and provider credentials unverified. This is NOT a new swap engine, payment processor, custody system, card issuer, fiat payout rail or autonomous trader.

## What it connects

Senda's four products remain **Trade**, **Pay & Send**, **Agents** and **Liquify**. The shared server-only gateway at `POST /api/services` exposes an explicit allowlist of *non-executing* actions:

| Action | Scope | Actual downstream |
| --- | --- | --- |
| `catalog.list` | `catalog:read` | Senda source-backed capability registry |
| `liquify.markets` | `liquify:read` | Senda's canonical 11-region Liquify registry |
| `liquify.rails` | `liquify:read` | Existing provider/research rail registry |
| `liquify.compare` | `liquify:quote` | Existing private Go Liquify `GET /v2/compare`; quote-only |
| `events.markets` | `events:read` | Existing Event Intelligence API market research |
| `events.market` | `events:read` | Existing Event Intelligence API market-detail research |
| `parralax.research` | `risk:read` | Existing PARRALAX finance server-side client; analysis only |
| `payments.usdc.request` | `payments:prepare` | Solana Pay unsigned link via Senda's existing exact-cent helper |
| `agents.capabilities` | `agents:read` | Actual bounded read/plan capability contract |

The gateway **cannot** sign, initiate withdrawals, place orders, execute FX, issue cards, deposit bank funds, or mark payments settled. A Solana Pay URI only describes an amount/recipient/mint; the *user's own wallet* must still sign any transaction, and chain/provider proof must still be reconciled.

### Source files

- `services/senda-gateway/registry.mjs`: actions, scopes and honest provider states
- `services/senda-gateway/core.mjs`: strict input allowlisting and pinned upstream server-only clients
- `services/senda-gateway/handler.mjs`: authenticated, bounded HTTP request, durable quota + audit
- `src/routes/api/services.ts`: TanStack server route; does not expose a browser key
- `services/senda-gateway/sdk/client.mjs`: server-to-server JavaScript SDK
- `services/senda-gateway/bin/senda.mjs`: read-only CLI
- `services/senda-gateway/provision.mjs`, `bin/key-admin.mjs`: operator-only scoped key issue/revoke
- `migrations/0012_senda_service_gateway.sql`: additive credential/quota/audit tables; no existing money or auth table is modified

## Configuration (private server only)

1. Provision a durable PostgreSQL `DATABASE_URL`. Do **not** use preview's ephemeral PGLite as a multi-tenant production service registry.
2. Apply the standard `migrations/*.sql` schema in the normal Senda deployment migration process, verifying DB role permissions and backup first.
3. In a trusted operator shell with `DATABASE_URL` and explicit `SENDA_KEY_ADMIN_CONFIRM=YES`, issue a key:
   `node services/senda-gateway/bin/key-admin.mjs issue senda-internal catalog:read,liquify:read 7`
4. Store the **one-time** returned secret only in a managed secret vault. Never paste the token into browser code, screenshots, telemetry, a PR, CLI history or build output. The DB retains its SHA-256 digest only. Revoke by hash with `key-admin.mjs revoke <sha256>`.
5. Set `SENDA_SERVICES_ENABLED=true` on the **server only**, after private ingress, tenant onboarding, throttling and API smoke tests; default is disabled.
6. Optional downstream settings (on server only):
   - `SENDA_LIQUIFY_ORIGIN` and 32+ character `SENDA_ROUTER_INTERNAL_KEY`
   - `SENDA_EVENT_SERVICE_ORIGIN` and `SENDA_EVENT_SERVICE_KEY`
   - `PARRALAX_FINANCE_ORIGIN` and `PARRALAX_FINANCE_SERVICE_TOKEN`
7. Do not use `VITE_` prefixes for any of these secrets. Do not forward service tokens in browser requests.

### Server SDK

```js
import {createSendaServicesClient} from "./services/senda-gateway/sdk/client.mjs";
const senda=createSendaServicesClient({
  origin:process.env.SENDA_SERVICE_ORIGIN,
  serviceToken:process.env.SENDA_SERVICE_TOKEN
});
const markets=await senda.markets({region:"mx"});
const capabilities=await senda.agentCapabilities();
```

### CLI (operator/agent host, not browser)

```sh
export SENDA_SERVICE_ORIGIN=https://your-approved-senda-host.example
# Inject SENDA_SERVICE_TOKEN from the private secret manager.
node services/senda-gateway/bin/senda.mjs catalog
node services/senda-gateway/bin/senda.mjs markets mexico
node services/senda-gateway/bin/senda.mjs rails mx
node services/senda-gateway/bin/senda.mjs agent
# Creates an unsigned payment request; does not send funds:
node services/senda-gateway/bin/senda.mjs pay-request <solana-address> 125
```

## Guardrails and operational readiness

- Each service key has a tenant ID, one or more allowlisted scopes, expiration and revocation state. A SQL UPSERT applies a per-key fixed-window per-minute quota across application instances.
- HTTP requires a strict Bearer token, application/json, <= 8 KiB body, exact action/argument allowlists, and a private PostgreSQL connection. Invalid/missing secrets and upstream provider failures are errors, never fake data or fallback execution.
- Server origin validation rejects client-chosen endpoints and credentials embedded in URLs. Only explicitly configured private service origins are used.
- Audits store tenant ID, hashed-key suffix, action, request ID, outcome and duration—not provider keys, request payloads, wallet keys, account numbers, beneficiaries, or recipient addresses.
- **Tenant limitation:** external service adapters are currently research-only; the gateway conveys tenant ID internally, but downstream account-level data isolation must be independently certified before enabling any user-specific provider operation. No such financial operation is in this action list.
- **Rate-limit limitation:** the DB quota is a credential cap, not a DDoS/WAF replacement. Add private ingress, identity-aware tenancy, IP/request limits, upstream circuit breakers and monitoring before public exposure.
- **Status limitation:** `configured-unverified` means secrets exist, not provider permission, uptime or live settlement.
- **Rollout:** start with a private internal service key, catalogue/market discovery, then read-only Liquify comparisons. Do not publicly expose until full typecheck/build and a real DB quota/audit test pass. Check mobile/desktop sessions and payment paths remain unchanged.
- **Rollback:** immediately set `SENDA_SERVICES_ENABLED=false`; retain audit rows, revoke any compromised key, and do not destroy existing Senda wallet/payment data.

Validation command: `node --test scripts/senda-services.test.mjs`. This uses stubbed SQL/provider outputs, so a passing test does **not** validate live providers or PostgreSQL. Run `npm run typecheck`, `npm run build:dev`, database integration tests, network boundary tests and authenticated private API smoke tests on an actual clone/deployment. Existing wallet, trade, money and Liquify tests must remain passing independently.

**Not connected:** Bitso Business FX/SPEI, bank/card issuance, production on-chain PARRALAX treasury, autonomous agent financial execution. The gateway does not advertise or activate those services.
