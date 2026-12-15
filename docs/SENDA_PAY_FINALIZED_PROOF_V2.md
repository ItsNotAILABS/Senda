# SENDA Pay — finalized mainnet USDC reference proof v2

**Mode:** read-only blockchain verification; merchant reconciliation is opt-in. This change introduces no wallet keys, transactions, delegated spending, bank payout, or merchant credit facility.

## Vertical slice

Senda already has `payments.invoice.create`, `payments.invoice.get`, `payments.invoice.reconcile`, immutable invoice terms, tenant-scoped SQL permissions, and unique reference/signature constraints (migration `0024_senda_merchant_invoices.sql`). This work **extends** that production code, without replacing its payment paths.

1. Merchant creates an invoice with an immutable recipient, USDC amount in integer cents, and server-random reference key. Senda returns a non-custodial Solana Pay URI.
2. A payer signs and sends the USDC transfer in their own wallet; this gateway never broadcasts.
3. Merchant supplies the observed transaction signature to existing reconcile API.
4. Existing verification reads the stored invoice terms from the tenant-bound database and examines the compiled classic SPL TransferChecked instruction, USDC mint, reference and exact recipient balance change.
5. When both private server flags are enabled, an **additional** independent proof verifies the configured Solana RPC's mainnet genesis hash, discovers the transaction by invoice reference (`getSignaturesForAddress`), requires `getSignatureStatuses` with `confirmationStatus=finalized`, matches its slot, and retrieves the exact finalized raw JSON transaction (`getTransaction`).
6. The additional proof checks the exact signature, slot, read-only reference key on the **same** SPL transfer instruction, native classic SPL token program, USDC mint, raw integer amount, recipient token-account credit and aggregate net wallet USDC increase. Only then may the **existing** immutable invoice SQL reconciliation proceed.
7. Existing DB constraints enforce unique receipt signature and unique reference; no provider observations or service credentials get automatic spending rights.

## API

New action `payments.usdc.proof` is separately scoped `payments:verify`. It performs **read-only** finalized mainnet evidence checks, never an invoice write. Existing action `payments.usdc.verify` remains unchanged. Existing `payments.invoice.reconcile` optionally calls the strict proof after its existing evidence check.

```js
const sdk = createSendaServicesClient({
  origin: process.env.SENDA_SERVICE_ORIGIN,
  serviceToken: process.env.SENDA_SERVICE_TOKEN
});
const proof = await sdk.proofUsdc({
  signature: finalSignature,
  recipient: merchantWallet,
  reference: immutableInvoiceReference,
  cents: 2501
});
// proof.verified is chain evidence only; proof.invoiceSettled is always false.
// Use the existing merchant invoice reconciliation action for a persistent credit decision.
```

CLI: `senda pay-proof <signature> <recipient> <reference> <cents>`.

## Activation and rollback

- `SENDA_SERVICES_ENABLED=true`: existing gateway setting with a durable PostgreSQL scoped credential and audit log.
- `SENDA_PAYMENT_PROOF_ENABLED=true`: exposes the additional, non-executing proof method.
- `SENDA_FINTECH_SOLANA_RPC=https://...mainnet...`: server-only configured HTTPS RPC. Wrong genesis hash rejects; browser or API callers cannot select RPC.
- `SENDA_MERCHANT_PROOF_V2_ENABLED=true`: opt-in additional strict check before existing merchant invoice reconciliation. Existing `SENDA_MERCHANT_ENABLED` still controls invoices.
- Rollback: disable `SENDA_MERCHANT_PROOF_V2_ENABLED` and/or `SENDA_PAYMENT_PROOF_ENABLED`. There is no migration or wallet change in this PR.

## Test/evidence limitations

- The verifier reads a bounded reference-history page (max 8 by default) and **does not scan infinite history**. A valid older signature could be reported as `not-found` until historical backfill; never infer a failed payment solely from absent RPC history.
- Requires classic SPL Token `Transfer` or `TransferChecked`, canonical Solana USDC mint, owner metadata and exact raw token movement. Missing token metadata, unsupported layouts, Token-2022, incorrect recipient, wrong chain, partial/failed finality, duplicate or ambiguous transfer and incompatible amounts are **not** a positive proof.
- This verifies **a chain fact**, not a merchant-banking settlement or delivery. `verified:true` never indicates `invoiceSettled` or `merchantCredited`. Only existing tenant-scoped DB reconciliation may attach it to an immutable invoice, and **unique** signature/reference constraints prevent double attribution.
- Unit/integration tests use deterministic RPC fixtures. They are not mainnet transfer receipts. Before enabling flags, require green repository CI and actual user-authorized, historical finalized mainnet transfer evidence. No funds or blockchain transactions were submitted for this change.
