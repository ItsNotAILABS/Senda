# Liquify receipt history

The signed-in **Recent Liquify receipts** panel on `/liquify` is an optional account-history surface for the existing Liquify Jupiter V2 submission ledger. It is **not** general wallet history, an executable quote, or authority to repeat an order. Existing signing and submission behavior does not change.

- The private list returns the 12 most recent recorded submissions for the signed-in Senda account, including a pending submission whose provider response is unknown. It does not require an old ticket or a fresh wallet signature.
- Recheck uses the selected, account-scoped ledger ID and that row's exact signature. It verifies the configured Solana mainnet RPC before reading chain status. Only independently corroborated status/finality and exact wallet SPL settlement qualify as new evidence. A stale terminal row that cannot be corroborated remains a recorded state, not proof to retry.
- Recovery never opens a Jupiter order, sends or replays a signed transaction, or stores signed wire bytes. A manual recheck can update the existing private status and settlement evidence; listing never changes it.
- Both server actions are private, no-store, same-site, and authenticated. No user ID, RPC URL, signer, or provider credential is accepted from the caller.

## Release gate

History is **off by default**. The separate server-side flag is `SENDA_LIQUIFY_RECEIPT_HISTORY_ENABLED=true`. A configured database and verified session authentication are required; the shared development identity is rejected. Manual recheck additionally needs an existing operator-configured `SENDA_SOLANA_RPC_URL`. Neither `SENDA_LIQUIFY_EXECUTION_ENABLED` nor the Jupiter key is required. Use the existing Liquify migrations `0012` and `0023`; this patch adds none.

Before enabling, verify an isolated staging database, signed-out and second-account denial, multi-tenant session switching, no-store headers, fixed limit/query plan, receipt after browser reload, RPC errors and rate limits, and separation of recorded status from verified settlement. Confirm staging has no enabled order signing or submission. No live wallet proof is needed for this source review.

`node --test scripts/liquify-history-store.test.mjs` exercises the actual SQL against a fresh local PGlite database and uses deterministic RPC fixtures. It does not call a provider or certify deployed auth, operational rate limits, or production PostgreSQL.
