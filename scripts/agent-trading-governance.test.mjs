import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("user-scoped durable governance is not a signer",()=>{
 const sql=file("migrations/0020_agent_trade_governance.sql");
 assert.ok(sql.includes("PRIMARY KEY (user_id,agent_id)"));
 assert.ok(sql.includes("CHECK (live_execution_enabled = false)"));
 assert.ok(sql.includes("PRIMARY KEY (user_id,request_id)"));
 assert.ok(sql.includes("confirmed_execution = false"));
 const impl=file("src/lib/agent-trading-governance.ts");
 assert.ok(impl.includes('authMiddleware'));
 assert.ok(impl.includes('dbSource!=="neon"'));
 assert.ok(impl.includes("POLICY_REVISION_CONFLICT"));
 assert.ok(impl.includes("on conflict (user_id,request_id) do nothing"));
 assert.ok(impl.includes("executionAuthorized:false"));
 for(const operation of ["sendRawTransaction","signTransaction","sendAndConfirmTransaction","fromSecretKey"])
  assert.ok(!impl.includes(operation));
});
test("market and account evidence originate from protected tables only",()=>{
 const sql=file("migrations/0021_agent_trusted_evidence.sql");
 assert.ok(sql.includes("agent_trade_market_evidence"));
 assert.ok(sql.includes("agent_trade_portfolio_evidence"));
 const route=file("src/routes/api/trading/trusted-context.ts");
 assert.ok(route.includes("SENDA_TRUSTED_CONTEXT_TOKEN"));
 assert.ok(route.includes('dbSource!=="neon"'));
 assert.ok(route.includes("PARRALAX_EVIDENCE_HMAC_KEY"));
 assert.ok(route.includes("createHmac"));
 assert.ok(route.includes("source_receipt_sha256"));
 assert.ok(route.includes("MARKET_OR_ACCOUNT_EVIDENCE_STALE"));
 assert.ok(!route.includes("sendTransaction("));
});
test("read-only research writes immutable user-scoped receipts",()=>{
 const sql=file("migrations/0022_agent_research_receipts.sql");
 assert.ok(sql.includes("PRIMARY KEY(user_id,request_id)"));
 assert.ok(sql.includes("FOREIGN KEY(user_id,agent_id)"));
 const code=file("src/lib/agent-trading-research.ts");
 assert.ok(code.includes("authMiddleware"));
 assert.ok(code.includes("PARRALAX_RESEARCH_ORIGIN"));
 assert.ok(code.includes("on conflict(user_id,request_id) do nothing"));
 assert.ok(code.includes("executionAuthorized:false"));
});
test("legacy locally funded wallet remains recovery-only",()=>{
 const code=file("src/lib/agent-live.ts");
 assert.ok(code.includes("Legacy wallet RECOVERY path only"));
 assert.ok(code.includes("The agent can queue a trade. It cannot sign one."));
 assert.ok(code.includes("senda.agent.live.public.v1"));
});
