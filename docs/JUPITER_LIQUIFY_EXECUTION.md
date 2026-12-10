# Liquify Jupiter V2 execution lane — verification notes

Date: December 8, 2026. This is an independently gated path; it does not replace the current SENDA wallet-signed trading implementation.

## Pipeline
1. Authenticated user prepares exact owner/mints/integer raw amount/minimum output/max slippage.
2. Server issues Jupiter /swap/v2/order with taker, validates response, v0 transaction, signer layout, and co-signatures.
3. Server returns original wallet-ready base64 order + short-lived HMAC ticket binding the message, other signer slots, request ID, fees, user, owner and exact amounts.
4. User directly signs in their connected wallet. Server verifies Ed25519 owner's signature on exact message and verifies cosigner signature continuity.
5. Server atomically writes request_id and signature to Postgres BEFORE calling /swap/v2/execute, and cannot dispatch a second attempt with the same request ID.
6. Provider result is recorded separately; a timeout, HTTP 429, or Success is not finality.
7. RPC getSignatureStatuses reconciles chain status and slot. Receipt remains pending until a verified status is observed.

## Gate
SENDA_LIQUIFY_EXECUTION_ENABLED=true, authenticated Better Auth session, a production DATABASE_URL, SENDA_JUPITER_API_KEY, SENDA_LIQUIFY_TICKET_SECRET (at least 32 cryptographically random bytes encoded in hex), and SENDA_SOLANA_RPC_URL (HTTPS) are all required.

No unattended signing, server wallet keys, synthesized balances, second retry on uncertain outcomes, or simulation fallback.
Intent uses <=100 bps user slippage. Only v0, owner-fee-payer Jupiter orders are accepted initially; gasless/sponsored variants require separate authorization review. For JupiterZ RFQ, all cosigner signatures must validate. A user's signature never implies an agent can sign on their behalf.

## Release blockers
CI npm run typecheck, npm test, npm run build:dev, and actual wallet/provider/RPC/browser tests. Review liquify_execution migration on Neon, provider API contract and signature verification. Keep this feature OFF until checks and live transaction evidence are recorded.
