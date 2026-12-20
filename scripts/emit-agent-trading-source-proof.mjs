/**
 * Reproducible source integrity manifest. Does not invent passing tests or
 * external transactions. CI uploads this only after real checks succeed.
 */
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
const paths=[
 "migrations/0020_agent_trade_governance.sql",
 "migrations/0021_agent_trusted_evidence.sql",
 "migrations/0022_agent_research_receipts.sql",
 "src/lib/agent-trading-governance.ts",
 "src/lib/agent-trading-research.ts",
 "src/components/agent-trading-control.tsx",
 "src/routes/api/trading/trusted-context.ts",
 "integrations/parralax-trading/client.mjs",
 "integrations/parralax-security/envelope.mjs",
 "integrations/open-source/catalog.json",
 "docs/SENDA_PARRALAX_AGENT_TRADING_OPERATIONS.md"
];
const files=paths.map(path=>({path,sha256:createHash("sha256").update(readFileSync(path)).digest("hex")}));
const report={schema:"senda.agent-trading.source-proof.v1",
 generatedAt:new Date().toISOString(),repository:"ItsNotAILABS/Senda",
 gitCommit:process.env.GITHUB_SHA||null,files,
 validation:"FILE_INTEGRITY_ONLY",
 productionDeployed:false,solanaTransactionSignatures:[],
 note:"Run CI separately; hashes do not prove application tests, account balances, signatures or market data."};
mkdirSync("artifacts/agent-trading",{recursive:true});
writeFileSync("artifacts/agent-trading/source-proof.json",JSON.stringify(report,null,2)+"\n");
console.log("Wrote",files.length,"source hashes; no trade receipts implied.");
