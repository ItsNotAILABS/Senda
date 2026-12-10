# Gateway PostgreSQL certification

Follow-up to merged PR #80. This suite uses the existing migration, provisioning functions, authorization and HTTP handler, with node-postgres pools replacing only the SQL transport seam. No SQL responses are mocked. The normal unit suite remains useful for fast failure-path coverage.

## Run locally (Docker + Node 22)

Run from an isolated checkout with pg installed (the existing package dependency). No production environment files or provider credentials should be loaded.

```sh
docker run -d --name senda-gateway-it -p 127.0.0.1:55432:5432 \
  -e POSTGRES_PASSWORD=integration-only-admin \
  -e POSTGRES_DB=senda_gateway_integration postgres:16
# Wait until pg_isready and TCP authentication succeed.
env -u DATABASE_URL -u PGHOST -u PGDATABASE -u PGSERVICE SENDA_GATEWAY_PG_TEST=1 \
  node --test scripts/senda-services.postgres.integration.mjs
docker rm -f -v senda-gateway-it
```

Use a fresh disposable container for each run; the suite refuses a database with existing public tables. The workflow performs a database restart and verifies the acknowledged audit and consumed quota survive. GitHub Actions publishes TAP, restart result, revision and image ID. Do not run the production migration script or enable the deployed gateway.

## Coverage and limitations

- Two independent connection pools compete for one credential's fixed-minute quota (100 requests, exactly 60 admitted and 40 limited); a separate credential stays independent.
- Actual generated credentials, digest storage, scope enforcement, tenant-bound audit attribution, spoofed tenant rejection, committed revocation and database-clock expiration.
- Least-privilege runtime role; deny audit reads and credential mutation; real permission failures, restore grants and reconnect; audit insert precedes success acknowledgment.
- A failed audit consumes quota by design. No automatic replay or idempotency guarantee.
- Revocation and expiry are checked before quota consumption; already-authorized in-flight requests may finish. This suite verifies post-commit rejection, not linearizable cancellation of in-flight work.
- Auth failures and quota denials are not currently persisted in the service audit table. Tenant isolation is at the gateway credential/scope/attribution layer, not row-level security or tenant isolation of external provider data.
- Restart test proves persistence over a normal container restart, not power-loss safety, backups, failover, or Neon-specific connectivity.
- Unsigned payment-link construction only; no signer, provider calls, on-chain transactions, production configuration, or financial execution.
- Passing this suite does not certify the deployed route, private ingress, upstream permissions, or the whole application. Keep production gateway default-off until separately authorized.
