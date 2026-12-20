# SENDA canonical boundaries

Repository: https://github.com/ItsNotAILABS/Senda

Always inspect current main and PRs first. As of December 2026, key paths:
- src/lib/liquify-v2.ts and src/lib/liquify-quality.mjs — indicative authenticated comparison and staleness guards.
- src/lib/liquify-execution.ts and src/lib/liquify-execution-core.mjs — gated order/ticket/submit/receipt lane; not production-certified.
- src/components/liquify-route-compare.tsx and src/components/liquify-execution-desk.tsx — research and owner-approved execution UI.
- src/lib/jupiter-agent.mjs — research-only deterministic proposals, explicitly no signing authority.
- migrations/0012_liquify_execution.sql — one-shot submission receipts; never store a key or raw signed bytes.
- src/lib/phantom.ts, src/lib/tx-journal.mjs, src/lib/journaled-send.mjs — preexisting working wallet and recovery paths; do not replace.

On every task, mark verified LIVE, DEVNET, PARTIAL, SIMULATED or BROKEN with evidence. PR #83 is draft until CI and real wallet/provider/DB QA. Keep SENDA_LIQUIFY_EXECUTION_ENABLED unset/false. Business logic, payments and agent scope must be governed by existing user authorization and risk limits.
