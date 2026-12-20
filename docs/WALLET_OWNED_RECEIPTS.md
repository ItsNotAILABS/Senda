# Senda account-verified cross-device receipts

Source status: **PARTIAL, disabled by default.** The signed-in Senda user and Solana wallet must each prove identity independently. No wallet private key, spend mandate, or bank beneficiary is stored by this feature.

## End-to-end customer workflow
1. In `/payments/activity`, the already signed-in user connects their intended Solana wallet.
2. `requestWalletOwnership` creates a unique 256-bit challenge, a 5-minute expiry, and a canonical domain/user/wallet/network-bound message. A PostgreSQL atomic quota limits issuance to five requests per account per five minutes.
3. The user's Phantom wallet signs **text only**, not a transaction.
4. Server verifies the Ed25519 message signature with the exact Solana wallet public key. The proof is consumed once and the wallet link is established in one PostgreSQL statement. A wallet already linked to another Senda user cannot be silently reassigned.
5. `myOwnedReceipts` checks the authenticated Better Auth user and persisted wallet link before querying Senda's existing chain-verified receipt index, using its (slot, signature) pagination.
6. Another device signed in to the **same Senda user** can display persisted public-chain receipts. Device-local transaction recovery notes remain on that device; the system never promises that those local notes or pending transfers are synced.

## Additive components
- `migrations/0023_wallet_owned_receipts.sql`: owner links, single-use challenges, atomic issuance quota.
- `src/lib/wallet-ownership.mjs`: server-only Ed25519 verification and SQL-backed account link/receipt authorization.
- `src/lib/wallet-ownership.functions.ts`: Better Auth session-enforced server actions.
- `src/components/wallet-receipt-sync.tsx`: optional activity-screen controls. Existing transaction sending and journaling untouched.
- `scripts/wallet-ownership.test.mjs`: generated Ed25519 key signatures, replay and unauthorized receipt tests, mocked SQL.
- `scripts/wallet-ownership-postgres.test.mjs`: isolated actual PostgreSQL concurrence, expiry, keyset-pagination and tenant-boundary tests. Skips if no designated test database.

## Deployment gates
Default disabled. To enable for limited testing **only after an isolated test and mobile QA**, set `SENDA_WALLET_LINK_ENABLED=true`, `SENDA_ACTIVITY_INDEX_ENABLED=true`, `DATABASE_URL` and optionally `SENDA_WALLET_LINK_DOMAIN=senda.pocketnova.app` in the private server environment. These are not `VITE_` browser secrets.

The pre-existing chain receipt index stores only confirmed public-chain observations from Senda's server Solana RPC. It does not contain off-chain payouts, bank settlements, or locally recorded pending-transfer details. A verified wallet link is **not** payment authorization. Never treat a signature proof as a transfer signature.

### Verification and rollback
- Run `node --test scripts/wallet-ownership.test.mjs` and isolated PostgreSQL test `SENDA_WALLET_TEST_DATABASE_URL=postgres://.../senda_wallet_test node --test scripts/wallet-ownership-postgres.test.mjs`.
- Run `npm run typecheck`, `npm run build:dev`, and the existing wallet receipt/recovery tests.
- Verify real Phantom `signMessage` desktop and in-app browser; rejection, wrong account, offline RPC, expired challenge and two-device session changes.
- Observe DB locks, P95 latency, auth failures and limiter behavior. Do not expose private wallet identity through public APIs.
- Roll back by setting `SENDA_WALLET_LINK_ENABLED=false`. Preserve existing wallet/transaction history, keys and local journals. Do not drop account-link tables on rollback.

Evidence status: source and test suites committed; no customer wallet was signed, no funds were moved, no real PostgreSQL run or production browser certification is claimed by this document.
