# SENDA Service Exchange Protocol (SXP) v1

**Status: PARTIAL — implemented and locally conformance-tested; no deployed API or real-chain payment certified.**

SXP is an interoperability protocol for commercial AI/compute work and fintech services. Two independently controlled Ed25519 identities exchange signed, versioned statements. It binds a service, artifact, input, agreed price, designated USDC recipient, and delivery commitments without handing an agent a wallet key. An independently transmitted packet can be verified in JavaScript or Python without access to SENDA's servers.

This is a pay-on-client-acceptance profile, not an escrow, credit product, bearer instrument, identity registry or computation proving system. It does not grant execution permission. Existing SENDA wallet and Jupiter trading are unmodified.

## Wire format (normative)

- An envelope is `{"message": {...}, "signature": "<base58 Ed25519 64 bytes>"}`. The packet has exactly four fields: `offer`, `acceptance`, `delivery`, `decision`. Offer is mandatory; absent subsequent phases MUST be explicit JSON null. Do not skip phases.
- Each message has exactly the fields in the table below. To sign, serialize the array `["senda.service-exchange.v1", phase, "solana-mainnet", "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", ...orderedValues]` as compact UTF-8 JSON without a BOM, whitespace, newlines or exponent notation. All strings in signing messages are bounded ASCII, all numeric values are integers in the JavaScript safe range. Input object field ordering is irrelevant. The phase and version prevent reinterpretation of a signature as another protocol or transaction.
- A message identifier is lowercase hex SHA-256 of that exact unsigned canonical byte sequence. The signature covers the entire canonical byte sequence (not a hash or hex representation). Public keys and signatures use canonical base58 representation of exactly 32 and 64 bytes respectively. Ed25519 signing happens outside this library (e.g. the wallet's explicit message signing or a service's protected signing host).
- The offer nonce MUST be generated with 32 cryptographically random bytes and encoded as 64 lowercase hex digits. Digests are SHA-256 over original artifact/input/output/evidence bytes, not display text or a URL. Receivers independently verify bytes and pin expected counterparties; a digest or signature alone is never proof of model quality or correct execution.
- Times are integral Unix milliseconds. Offer acceptance window: 1 ms through seven days after issuance; delivery deadline: 1 ms through thirty days after acceptBy. Signed timestamps must be monotonic and no later than verifier time. These are **self-attested timestamps**, not trusted server/chain timestamps.
- `tenant` and `service` are 1–128 ASCII characters, start with alphanumeric and then allow alphanumeric, dot, underscore, colon or hyphen. Buyer and provider are distinct keys. Price is 0–1,000,000 integer cents (0 is free); native USDC on Solana mainnet is the only supported paid profile. The designated recipient is explicit and can differ from provider. Six-decimal USDC raw amount = cents × 10,000.
- Identical signed messages may be independently verified repeatedly. The offer ID is the stable business correlation key, not the acceptance ID. This implementation has no global agreement registration, cancellation, revocation, uniqueness reservation, or settlement credit ledger. An application MUST persist unique offer ID/nonce and evidence/signatures transactionally before introducing any value-changing side effects.

| Phase | Signing key | Ordered values | Meaning |
| --- | --- | --- | --- |
| offer | provider | tenant, nonce, buyer, provider, recipient, service, artifactSha256, inputSha256, priceCents, issuedAt, acceptBy, deliverBy | Fixed terms and expected input/executable |
| acceptance | buyer | offerId, acceptedAt | Buyer agrees to this exact offer; no spending authority |
| delivery | provider | acceptanceId, outputSha256, evidenceSha256, deliveredAt | Provider attests delivery of those byte commitments |
| decision | buyer | deliveryId, decision, decidedAt | Buyer accepts or disputes that delivery |

`decision` is exactly `accepted` or `disputed`. A dispute is recorded as signed evidence; it does not initiate refunds or an arbitration process. Valid phase results: offer-open, offer-expired, agreement-signed, delivery-deadline-passed, provider-delivery-attested, client-accepted, client-disputed. Historical valid signatures remain verifiable after deadlines. Real issuance/receipt timestamps and revocation checks are separate operational concerns.

## Payment rail

1. After client-accepted, `protocol.exchange.request` verifies all signatures and derives the unique-per-offer reference: base58(SHA-256(UTF8(compact JSON array `["senda.service-exchange.v1","payment-reference","solana-mainnet",offerId]`))). No reference is returned for a free agreement.
2. It creates an **unsigned** Solana Pay transfer request using the agreed recipient, exact cents, USDC mint and reference. A wallet must independently display and sign a transaction; SXP neither signs nor broadcasts it. Repeating the request returns the same terms/reference, but does not prevent duplicate wallet transfers. The recipient must not accept a second transfer as a second credit.
3. `protocol.exchange.payment` accepts the packet and transaction signature only, then uses the existing gateway finalized-transfer verifier; the RPC endpoint is operator-configured, genesis checked, and no client-selected RPC is accepted. It matches the direct SPL TransferChecked instruction, reference, exact raw output and recipient change. `transferTermsMatched` is true only for the matched finalized-transfer result.
4. Payer identity, block time relative to the agreement, unique-credit accounting, actual successful work and actual deployed provider access are NOT established by that result. A sponsor can pay; this verifier does not establish whether the buyer funded the transfer. It never reports invoice credit, settled funds or authority. The separate existing merchant invoice ledger is not mutated. Do not treat a signed decision as a transaction approval.

This profile deliberately supports no card, bank, bridge, exchange-order, automated treasury or on-chain escrow execution. Those require separately certified adapters/policies.

Reference standards: [Solana Pay transfer request](https://docs.solanapay.com/spec), [Solana getTransaction](https://solana.com/developers/docs/rpc/http/gettransaction).

## Integration

Portable JavaScript: `src/lib/protocols/service-exchange.mjs`.
Use `signingBytes(phase, message)` with an external message signer, `messageId` for links, `verifyExchange` with an independently provided tenant and expected buyer/provider, and `checkArtifact` to independently compare bytes. Never pass a private key into SXP.

Independent Python: `py/senda_exchange` (requires the Python cryptography package with Ed25519 support; tested with cryptography 50.0.0).

```sh
# Offline verification of a signed packet, caller pins trusted values:
PYTHONPATH=py python -m senda_exchange tenant-1 --buyer <expected-key> --provider <expected-key> < packet.json
```

Private service-to-service gateway (`/api/services`), existing credential, tenant, quota and audit admission:
| Action | Existing scope | Arguments | Effect |
| --- | --- | --- | --- |
| protocol.exchange.verify | agents:read | packet | Verify signatures and links; no identity/work/payment claim |
| protocol.exchange.request | payments:prepare | packet | Unsigned payment request after client acceptance |
| protocol.exchange.payment | payments:verify | packet, signature | Finalized transfer observation only |

SDK: `verifyExchange(packet)`, `prepareExchangePayment(packet)`, `verifyExchangePayment(packet, signature)`.
The authenticated tenant is compared against the signed tenant. Keys attested by a packet are not independently identity-verified; callers must separately pin registered counterparties before relying on them. No protocol action provisions keys, stores raw signed packets in audit, executes a mission, signs, credits a balance or withdraws. Gateway remains subject to existing server enablement/configuration.

## Conformance

```sh
node --test scripts/service-exchange.test.mjs scripts/senda-{services,fintech,merchant,commercial}.test.mjs scripts/liquify-settlement.test.mjs
PYTHONPATH=py python -m unittest senda_exchange.test_exchange -v
```

`scripts/fixtures/sxp-v1.json` includes real Ed25519 signatures from public test-only keys, exact signing bytes, phase IDs and reference; no real payment/production credentials. Tests cover signature alteration, wrong key/tenant, field and amount validation, cross-phase links, missing/out-of-order states, deadlines, repeat verification, artifact integrity, scope isolation, unsigned terms, mismatched/absent finalized transfer observations, wrong genesis, and gateway authentication/audit contract. RPC and database fixtures are deliberately local; none is represented as chain/provider execution.

## Release gates

- **PARTIAL** portable cryptographic protocol: Node and Python conformance tests run locally; external security review and browser wallet interoperability remain.
- **PARTIAL** gateway/SDK: source integrated; full application typecheck/build, actual PostgreSQL admission/audit and deployed endpoint tests remain.
- **PARTIAL** payment: source uses existing mainnet-only verifier; wallet signature + real finalized public chain transaction not tested. A durable unique-credit ledger must record verified signature, recipient delta, reference and reconciliation policy before commercial fulfillment.
- **PARTIAL** AI/compute: signed artifact/evidence commitments are portable, not verified computation. Integrate native ServiceOnSolana/Coffer evidence verifiers and trusted provider registration before autonomous execution.
- **PARTIAL** authority: this specification does not provide delegated budgets, revocation, escrow or on-chain policy. Future protocol work must enforce scoped capabilities and transaction uniqueness in the responsible execution system.

No mainnet execution flag, market flow, wallet key or provider configuration is changed by this patch.
