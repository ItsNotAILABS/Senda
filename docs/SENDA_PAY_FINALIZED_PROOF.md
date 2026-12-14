# SENDA Pay: finalized Solana USDC reference verification

This is a **read-only blockchain proof API**, not a payment capture, merchant settlement ledger, bank payout service, or delegated wallet signer. It builds on SENDA's existing `payments.usdc.request` gateway action without replacing its wallet or transfer paths.

## Business flow

1. Merchant or integrating app constructs a Solana Pay transfer request using a fresh, unique 32-byte Solana reference key (this must be immutable for its invoice), exact receiving wallet and integer cents. The gateway returns the unsigned Solana Pay URI.
2. The customer signs and sends a transfer **with their own wallet**. SENDA's service credentials never sign or broadcast.
3. The integrating merchant records that invoice's immutable reference, recipient, currency, cents and expected signature in its **own durable tenant-scoped invoice store**. The verification API does not create that binding.
4. The merchant calls `payments.usdc.verify` with `{to,cents,reference,signature}` using a service token with the separate `payments:verify` scope.
5. With `SENDA_PAYMENT_PROOF_ENABLED=true` and a server-only mainnet HTTPS `SENDA_SOLANA_RPC_URL`, the backend checks the Solana mainnet genesis hash, finds the reference in finalized history, verifies exact transaction signature and slot, requires success and `finalized` from `getSignatureStatuses`, then reads `getTransaction` with `encoding:"json"`, `commitment:"finalized"` and `maxSupportedTransactionVersion:0`.
6. The proof engine reads the compiled classic SPL Token `Transfer` or `TransferChecked` instruction with the reference **included as an extra read-only non-signing account on that transfer instruction**, verifies the canonical Solana USDC mint and integer raw amount, verifies the receiving token-account owner and exact account increase, and checks total recipient wallet USDC delta to avoid a transfer offset inside the same transaction.
7. A positive result supplies signature, slot, mint, reference, recipient, raw USDC received, evidence source, and `verified:true`. It always supplies `invoiceSettled:false`, `merchantCredited:false`, `financialExecution:false`. An actual merchant backend must separately perform **idempotent, uniquely keyed, tenant-scoped invoice attribution** before marking an invoice paid.

## API / SDK / CLI

```js
const sdk = createSendaServicesClient({
  origin: process.env.SENDA_SERVICE_ORIGIN,
  serviceToken: process.env.SENDA_SERVICE_TOKEN
});
const proof = await sdk.verifyUsdc(recipient, 2501, uniqueReference, finalizedSignature);
if (proof.verified) {
  // Independently atomically bind signature + invoice to this merchant once,
  // checking amount, mint, recipient and reference. NEVER send money here.
}
```

CLI: `senda pay-verify <recipient> <cents> <reference> <signature>`

Required: `SENDA_SERVICES_ENABLED=true`, durable PostgreSQL gateway key scopes, `SENDA_PAYMENT_PROOF_ENABLED=true`, `SENDA_SOLANA_RPC_URL=https://...mainnet...`. No browser-exposed credentials. No gateway service-key elevation from `payments:prepare` to `payments:verify`.

## Verification limitations and open gates

- **Supported:** classic SPL Token Solana USDC with a reference account appended directly to `Transfer` or `TransferChecked`. Native SOL, Token-2022, transfers with only a memo reference, account-state-only transfers, unsupported ALT layout, partially finalized history and missing token balances are **not** called verified.
- A matched finalized signature can be reused as a public fact. **This endpoint deliberately does not reserve a reference, bind a merchant account, or prevent invoice replay; such claims MUST be enforced by durable unique invoice state before settlement.** Do not treat `verified:true` as a sufficient receipt to release goods without this invariant.
- Reference history search is capped. If an expected signature is outside the recent page, the result may be `not-found`; the caller may need historical backfill separately. This avoids unbounded anonymous RPC requests.
- RPC status or transaction retrieval unavailable, wrong cluster, failed signature, reference in another instruction, invalid balances, mismatched amount/mint/recipient and ambiguous multiple transfers never yield `verified:true`.
- No customer funds were sent. Deterministic RPC fixtures are **tests**, not live mainnet settlement evidence. Production certification still requires successful GitHub test/build CI, mainnet historical transaction evidence and merchant-controlled invoice idempotency.
- Retain service gateway's tenant auth, quota, audit log and rate limits. Never pass user-provided RPC URLs or seed phrases.
