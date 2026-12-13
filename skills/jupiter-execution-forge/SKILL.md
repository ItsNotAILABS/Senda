---
name: jupiter-execution-forge
description: Inspect, harden and ship verified Jupiter Swap V2 order-to-execute integration in SENDA or other Solana repos; use for liquidity routing, wallet-signed swap automation proposals, agent market intelligence, transaction receipts and release certification. Never substitute simulated fills for execution.
---
# Jupiter execution operator
1. Inspect GitHub repo and current Jupiter docs before code. Work in canonical SENDA repo rather than creating a demo.
2. Treat quote, signed order, provider result, chain confirmed and finalized as distinct phases.
3. Never store or invent wallet keys. An agent may autonomously research markets but may not execute a trade without explicit, enforceable wallet delegation, signed limits and revocation. A chat instruction is not wallet authority.
4. Reject stale quote, wrong chain/mint/raw amount, expired order, slippage over user's ceiling, nonmatching message hash, invalid fee payer and invalid cosigner signatures.
5. Use a unique request ID, exact wallet signature, and durable DB claim before /execute; never retry ambiguous submission. Reconcile exact signature on-chain with getSignatureStatuses and getTransaction.
6. Test offline safety invariants and run production build, wallet browser, provider and RPC tests before enabling execution. State LIVE/DEVNET/PARTIAL/SIMULATED/BROKEN truthfully.
7. Document PR, SHA, exact receipts and release blockers. SENDA_LIQUIFY_EXECUTION_ENABLED must remain false without certification.

Official docs: https://dev.jup.ag/docs/swap/order-and-execute
Internal code: src/lib/liquify-execution.ts, src/lib/liquify-execution-core.mjs, migrations/0012_liquify_execution.sql.

## Live read-only Jupiter research probe

Run `JUPITER_API_KEY=<server-only-key> node skills/jupiter-execution-forge/scripts/jupiter_quote_agent.mjs <input-mint> <output-mint> <integer-raw-amount>` against the official no-taker Swap V2 order API. The probe cannot sign, prepare an executable order, broadcast, or execute. Its result is labelled LIVE_INDICATIVE_PROVIDER_QUOTE, never a completed fill. Do not paste API keys into issues or logs. Run `node --test skills/jupiter-execution-forge/scripts/jupiter_quote_agent.test.mjs` for deterministic offline tests. The repo inspection utility is `python skills/jupiter-execution-forge/scripts/probe_jupiter.py /path/to/repo`.
