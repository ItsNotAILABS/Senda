# SENDA and Medina Labs — protocol engineering program

**Design direction, not a statement of deployed infrastructure.**

The objective is a shared set of independently verifiable specifications and implementations for fintech and AI. Products remain separate; they share message and evidence contracts, not private signing authority.

## Reality ledger (source inspection, December 17, 2026)

| Subsystem | Evidence inspected | Status for these proposed cross-system protocols |
| --- | --- | --- |
| SENDA | ItsNotAILABS/Senda main 1e86e8d0; wallet-signed Jupiter/USDC per AGENTS.md, gateway, settlement core, receipts, bearer specification | PARTIAL — existing source, cross-system SXP candidate only |
| Services on Solana | FreddyCreates/serviceonsolana main; service_stake program, intelligence/mission store and recursive tree verifier | PARTIAL — native computation/mission code exists; SXP adapter and deployed verification not certified |
| CAPSULA | ItsNotAILABS/CAPSULA main; capsula/protocols.py and protocol atlas | PARTIAL — existing runtime, SXP Python verifier usable from a runtime but not yet embedded |
| PARRALAX treasury | SENDA integrations/parralax-treasury agent-money-policy.mjs reviews scoped requests without executable authority | PARTIAL — independent treasury authority not verified/deployed |
| Coffer | FreddyCreates/coffer main exposes README in fetched tree; related mission implementation inspected in serviceonsolana | PARTIAL — no standalone main-branch integration certified |
| SendaPay / bearer | SENDA docs/bearer-protocol.md identifies Sendapay slip as specified-not-built | PARTIAL — no new bearer issuance/redemption code in this patch |

## Protocol portfolio in engineering order

1. **SXP — Service Exchange Protocol.** Implemented first. Four signed phases, reproducible message IDs, public test vectors, two independent runtimes, pinned money terms, prepared wallet request, finalized transfer observation. This establishes the exact contract linking a task and its payment without treating a message signature as financial authority.
2. **VCAP — Value Capability Protocol.** Owner-signed scoped agent mandate bound to chain, owner, delegate, asset, recipient/program allowlist, per-operation and aggregate integer budgets, nonce, expiry, max concurrency, revocation epoch. Implement in the real treasury execution authority, with atomic reservations, on-chain enforcement if delegated signing is used, and receipts. Reuse the existing agent-money-policy as preflight; it is not enforcement.
3. **LQP — Liquidity Quote Protocol.** Venue observations vs executable quotes, quote ID, provider binding, timestamp/slot, expiry, fee, maximum input, minimum output, asset/decimals, confirmation and reconciliation. Reuse Liquify settlement observed net SPL deltas and Jupiter's wallet-owned execution; never synthesize fills.
4. **SLP — Settlement Ledger Protocol.** Double-entry integer accounting and globally unique provider event/signature IDs, durable journal, explicit reversals, idempotent reconciliation, separately gated payment rails. Extend existing money-settlement core and merchant invoice SQL rather than replacing them.
5. **CWP — Compute Work Protocol.** Content-addressed code/model version and inputs, resource limits, execution receipt, worker identity, checkpoint/recovery, independent verifier with proofs appropriate to each workload. Bridge native serviceonsolana mission evidence to SXP, then CAPSULA hosts and Coffer workers. A signed hash is not a computational proof.
6. **CAP — Clearing and Allocation Protocol.** PARRALAX clearing/treasury, collateral segregation, reserves, obligations, debt, margin, oracle age, settlement priorities and insolvency invariants. Build isolated accounting/reference simulations first, then audited contracts or responsible provider integration. No unsupported lending/guaranteed-return claims.
7. **Bearer protocol conformance.** Continue the existing bearer specification rather than invent an overlapping digital-cash standard. Implement and test risk-aware unique redemption, conflict recovery and exact reserves before marking a new profile operational.

## Common engineering requirements

- Versioned and domain-separated wire messages; deterministic integer units and cross-language conformance vectors.
- Inputs, outputs, permissions and state transitions explicit. Receipts identify their source, timestamp/slot/finality and error state; no simulated-success fallback.
- User wallet signs actual financial transactions. Computation identity is not wallet authority. Mandate enforcement must be at the real executor/contract, not UI.
- Scope and tenant boundaries, idempotent durable state transitions, replay controls, revocation, fail-closed verification, predictable retry and reconciliation.
- Independent tests and evidence of actual deployed runtime and network actions before using LIVE or DEVNET labels.
- Expand adapters only after the core protocol is tested. Add no new custody, execution or deployment authority by inference.

The immediate follow-up is native CWP evidence verification and VCAP durable reservation/revocation in an approved branch of the relevant execution repo, alongside SXP unique-offer/payment receipt persistence and genuine wallet/network certification.
