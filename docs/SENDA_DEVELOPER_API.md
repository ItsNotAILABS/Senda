# SENDA Developer API v1

One authenticated server-to-server endpoint for external developers, merchants, fintechs, wallets, applications and agents. It uses the existing Senda service gateway; no separate agent account or wallet is needed to query data.

POST /api/services, Bearer service key, application/json. Example:
    {"action":"markets.quote","args":{"network":"ethereum-mainnet","quote":{"input":"USDC","output":"WETH","amount":"100000000","slippageBps":50,"gasPriceWei":"auto"}}}

The network discriminator is required. Solana uses quote {inputMint,outputMint,amountRaw}; Ethereum uses {input,output,amount,slippageBps,gasPriceWei}. Raw amounts are integer strings in token base units. The response preserves venue-specific evidence and never grants signing authority. markets:quote explicitly allows both networks; narrower legacy scopes remain supported.

Other actions: catalog.list, liquify.markets, liquify.rails, liquify.compare, cyber.compare, events.markets, events.market, parralax.research, payments.usdc.request, agents.capabilities, usage.current. See registry.mjs for scopes. Payment requests are unsigned Solana Pay links; no funds are sent. All downstream connections require operator configuration and verified provider rights.

Commercial onboarding (trusted admin shell; do not log keys):
    SENDA_KEY_ADMIN_CONFIRM=YES node services/senda-gateway/bin/key-admin.mjs plan acme 10000 active
    SENDA_KEY_ADMIN_CONFIRM=YES node services/senda-gateway/bin/key-admin.mjs issue acme catalog:read,markets:quote,usage:read 30
Inject DATABASE_URL securely. Apply 0023 via the normal reviewed migration process, grant EXECUTE on public.senda_gateway_usage(text) to the restricted runtime role, never direct table access. Existing internal tenants without a plan keep their legacy per-key 60/minute cap. Enroll a commercial tenant before issuing any keys; never delete its plan. Suspend with the plan command and state suspended. Do not repurpose an internal tenant for an external customer.

Quota semantics: each admitted non-usage request counts once, including provider failure or invalid arguments after admission. Quota is a tenant-wide UTC calendar-month cap across keys; existing per-key minute limit remains. usage.current requires usage:read, consumes the per-key minute quota but not the monthly quota, and is available after exhaustion or suspension. Usage is credential-derived, not a caller-selected tenant. No billing charge, invoice, card collection, auto-upgrade or overage is implemented. Plans are manually administered; prices and service-level terms are separate contracts. Do not treat admission counts as billable successful requests. External resale/data licensing and financial eligibility need provider review.

Errors: 401 invalid/expired/revoked credential, 403 scope or plan suspension, 429 minute/monthly cap, 503 unavailable provider/store/audit. No automatic retry on ambiguous outcomes; callers should back off and use requestId for support.

Source release only until real PostgreSQL migration/concurrency tests, full application build, provider smoke tests, ingress controls and production configuration pass. No live customer onboarding or fees have been enabled.

External developers can use the static developer quickstart at /developers/index.html and the OpenAPI 3.1 contract at /developers/openapi.json after deployment. The existing PostgreSQL integration suite now applies both the admission and commercial migrations, uses function-only grants, and checks cross-key quotas, suspension and tenant isolation.

## Services on Solana and CYBER analytics

`finance.calculate` requires `finance:calculate`. Example args: `{ "calculation":"fee", "input":{"amountCents":10000,"feeBps":100,"fixedCents":30} }`. Set server-only SENDA_FINANCE_ENABLED=true and SENDA_FINANCE_ORIGIN to the reviewed Services on Solana HTTPS deployment. Only integer numeric fields are forwarded; no customer identities, API keys or financial execution. The pinned reference contract is copied exactly from FreddyCreates/serviceonsolana commit cf9c772ef449bc9aeeb0273e4b64d33f247c5fde (finance/calculations.mjs). The gateway verifies results against the reference and fails closed if upstream fails or differs; no silent local fallback. The upstream free tools remain available independently. CYBER analytics are recomputed from validated plans, with null for unavailable comparisons; no guaranteed savings. Commercial value is shared authentication, quotas, support and API consistency, not exclusivity over free arithmetic.
