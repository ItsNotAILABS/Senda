# Liquify V2: Chain-backed token settlement evidence

**Scope:** read-only reconciliation of existing signed swaps. Execution remains separately gated; no new signing authority, transaction submission, or autonomous spending is introduced.

## Evidence contract

1. Fetch `getSignatureStatuses` for the exact pre-recorded transaction signature; distinguish pending/confirmed/finalized/failed.
2. Only when **finalized**, request `getTransaction(signature, {encoding:"jsonParsed", commitment:"finalized", maxSupportedTransactionVersion:0})`.
3. Require the same transaction signature, a matching slot, successful `meta.err === null`, exact output/input token mints, and a matching wallet owner in `preTokenBalances` / `postTokenBalances`.
4. Calculate net wallet deltas with BigInt integer raw units. Account openings/closings count as zero on missing side; duplicate or malformed evidence fails closed.
5. Persist the observed net SPL input/output and slot separately from the indicative quote. Store user-requested minimum raw output in the original execution claim. Flag if observed output is below that threshold; do not rewrite trade status or claim a successful economic fill.
6. A missing owner, incomplete token metadata, missing RPC response, token-only ambiguity, failed transaction or unexpected native-lamport change yields **unavailable**, not a synthetic fill.

This is **net wallet SPL token movement**, not necessarily an isolated venue fill or a complete fee reconciliation. Native SOL fees/rent are *not* inferred from lamports. The quote remains indicative; observed output is only shown when evidence is independently available.

## Files and tests

- `src/lib/liquify-settlement.mjs`: exact deterministic reconciliation.
- `src/lib/liquify-settlement.d.mts`: typed result.
- `scripts/liquify-settlement.test.mjs`: positive, missing-account, failed, wrong-owner/signature, malformed and reverse-delta coverage.
- `migrations/0023_liquify_settlement.sql`: nullable evidence columns; no production rows modified until receipts are inspected.

Run `node --test scripts/liquify-settlement.test.mjs` then complete SENDA's full `npm run typecheck`, `npm test`, `npm run build:dev`. Verify database migrations in an isolated PostgreSQL database and check a previously authorized transaction on Solana before shipping UI. Missing CI/build/chain proof means **PARTIAL**, not LIVE.
