# Gateway PostgreSQL certification

Follow-up to merged PR #80. This suite uses the gateway migrations 0012 and 0013, provisioning functions, authorization and HTTP handler, with node-postgres pools replacing only the SQL transport seam. No SQL responses are mocked. The normal unit suite remains useful for fast failure-path coverage.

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
- Least-privilege runtime role: EXECUTE admission and INSERT audit only (plus schema/sequence usage); deny direct credential reads/mutation, quota mutation and audit reads; real permission failures, restore grants and reconnect; audit insert precedes success acknowledgment.
- A failed audit consumes quota by design. No automatic replay or idempotency guarantee.
- Migration 0013 introduces a SECURITY DEFINER admission function: credential lookup, row lock, clock-based expiry, scope and quota consumption execute in one statement. An operator revocation that obtains the row lock first prevents subsequent admission; a request admitted first may still finish. Tests explicitly observe a PostgreSQL lock wait before committing revocation or an expired credential. This is not cancellation of already-admitted requests.
- Auth failures and quota denials are not currently persisted in the service audit table. Tenant isolation is at the gateway credential/scope/attribution layer, not row-level security or tenant isolation of external provider data.
- Restart test proves persistence over a normal container restart, not power-loss safety, backups, failover, or Neon-specific connectivity.
- Unsigned payment-link construction only; no signer, provider calls, on-chain transactions, production configuration, or financial execution.
- Passing this suite does not certify the deployed route, private ingress, upstream permissions, or the whole application. Keep production gateway default-off until separately authorized.

## Migration and role rollout (not authorized for production in this PR)

The function owner must be a trusted migration role with access to the gateway credential and quota tables. PUBLIC execution is revoked. Grant EXECUTE on public.senda_gateway_admit(text,text,integer) to the dedicated gateway runtime role and verify the runtime's audit INSERT and sequence USAGE permissions. Do not grant direct credential or quota access solely to make admission work. The function assumes trusted operator control of the public schema and its objects. Existing application-wide DB role privileges require separate review; the integration role demonstrates a narrower permission boundary, not a deployed role split. Missing migration or EXECUTE permission fails closed with HTTP 503. Do not run npm run build against a production DATABASE_URL from this branch: the build runs the migrator. No release/deploy is authorized.
