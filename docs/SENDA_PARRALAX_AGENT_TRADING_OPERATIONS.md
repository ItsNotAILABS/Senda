# Senda Agent Trading Control Plane — deploy and operate

**Status: implementation source and UI committed; not production-certified, not live agent trading.**

Senda owns user authentication, authenticated agent registrations, revisions and immutable risk/research receipts. PARRALAX owns independent risk checks, live Jupiter read-only worker research, and an HMAC-verifying evidence adapter. Solana wallet signing and enforceable vault authority remain separate. Existing Senda Jupiter/Phantom signed trading is left intact.

## User flow

1. Open `/agents` and create a Senda workspace agent.
2. Under **Trading Governance**, select that actual agent, choose `observe`, `propose`, or `paused`, instrument and limits, then save. A Postgres policy row belongs to the authenticated user and cannot enable autonomous execution.
3. Observe-mode and proposal-mode agents can run **Jupiter read-only market researchers**. Token metadata and Jupiter V2 indicative quote checks run against real provider APIs, never simulated data. The independent portfolio-risk worker requires signed account/market evidence. Missing evidence => `HOLD`; unconfigured backend => `UNAVAILABLE`.
4. Proposal-mode agents can submit a quote-bound pretrade review. Only PARRALAX can return `APPROVAL_REQUIRED` after authenticating trusted source evidence; Senda logs every decision and never submits an order via this flow.
5. Actual Solana orders still use established Senda wallet-review/signing paths; this module cannot sign, transfer, close, or withdraw.

## Database

Apply migrations:
- `migrations/0020_agent_trade_governance.sql`
- `migrations/0021_agent_trusted_evidence.sql`
- `migrations/0022_agent_research_receipts.sql`

Production **requires** `DATABASE_URL` and enabled auth. PGLite fallback is deliberately rejected for agent governance because its state may disappear on restart. Decisions and research receipts are user-scoped; transaction execution fields have database CHECK constraints locked to false.

The trusted data tables are **NOT automatically populated**. An independent, authenticated market-data ingestion and portfolio reconciliation pipeline must verify provider records, wallet ownership and transaction finality, and write records with source receipt hashes and accurate freshness timestamps. No public browser endpoint writes these tables. Do not manually invent account equity or mark arbitrary venue quotes as verified.

## Private service configuration

| Senda server variable | PARRALAX equivalent | Use |
| --- | --- | --- |
| `PARRALAX_PRETRADE_ORIGIN` | Private pretrade process port 8793 | Risk evaluation |
| `PARRALAX_PRETRADE_SERVICE_TOKEN` | `PARRALAX_PRETRADE_SERVICE_TOKEN` | 32+ char service token |
| `PARRALAX_RESEARCH_ORIGIN` | Private research process port 8794 | Live read-only Jupiter researchers |
| `PARRALAX_RESEARCH_SERVICE_TOKEN` | `PARRALAX_RESEARCH_SERVICE_TOKEN` | Separate 32+ char token |
| `SENDA_TRUSTED_CONTEXT_TOKEN` | `PARRALAX_EVIDENCE_SERVICE_TOKEN` | Private signed-evidence lookup credential |
| `PARRALAX_EVIDENCE_HMAC_KEY` | `PARRALAX_EVIDENCE_HMAC_KEY` | Separate 32+ character signing secret |
| `PARRALAX_EVIDENCE_ISSUER` | `PARRALAX_EVIDENCE_ISSUER` | Stable trusted issuer ID |
| `DATABASE_URL` | Separate database optional | Durable Senda Postgres |
| N/A | `PARRALAX_EVIDENCE_ORIGIN` | Senda HTTPS origin hosting `/api/trading/trusted-context` |
| N/A | `SENDA_JUPITER_API_KEY` | Jupiter Tokens V2 and Swap V2 read-only requests |

Store all credentials in service secret managers. Do not use `VITE_*` browser variables for private tokens. Restrict network ingress to authenticated services/mTLS, rotate token pairs, implement per-tenant request quotas, and monitor 401/403/429/5xx rates.

## Verify

```sh
npm ci
npm run db:migrate
node --test scripts/agent-trading-governance.test.mjs \
  integrations/parralax-security/envelope.test.mjs \
  integrations/parralax-trading/client.test.mjs
npm run typecheck
npm test
npm run build:dev
```

PARRALAX:
```sh
node --test services/agent-trading/*.test.mjs
node services/agent-trading/main.mjs
# Separate private process/port:
node services/agent-trading/research-main.mjs
```

**Operational quality gates:** verify 2 authorized users' policy isolation, stale source rejection, incorrect HMAC denial, replayed request IDs, limits revision conflict, Jupiter outage, research veto and timeouts, database loss/recovery, and UI/mobile wallet coexistence. Do not proceed to unattended mainnet execution without audited on-chain budget enforcement, secure signing, real order receipts, fill reconciliation and legal/compliance review.

## Production truth

The code commits establish real infrastructure contracts, but the complete flow is not deployed or validated against funded accounts. PARRALAX's risk engine can only review when a trusted reconciler populates real state. There is no invented performance, automated profitable strategy, authenticated on-chain vault funding or autonomous execution in these commits.
