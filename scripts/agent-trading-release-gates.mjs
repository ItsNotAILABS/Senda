/**
 * Agent trading release gates — local/self-hosted, independent of GitHub Actions.
 * Requires npm dependencies and Postgres-compatible schema tests.
 * A receipt is emitted only if every command exits with status 0.
 */
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
const commands=[
 ["node",["--test","scripts/agent-trading-governance.test.mjs","scripts/agent-trading-db.test.mjs",
  "integrations/parralax-security/envelope.test.mjs",
  "integrations/parralax-trading/client.test.mjs","integrations/open-source/catalog.test.mjs"]],
 ["npm",["run","typecheck"]],
 ["npm",["test"]],
 ["npm",["run","build:dev"]],
 ["node",["scripts/emit-agent-trading-source-proof.mjs"]]
];
const evidence={schema:"senda.agent-trading.validation.v1",
 startedAt:new Date().toISOString(),
 revision:process.env.GIT_COMMIT||process.env.GITHUB_SHA||null,
 checks:[],overall:"FAIL",mainnetExecutionCertified:false,
 onchainTransactionSignatures:[]};
for(const [command,args] of commands){
 const start=Date.now();
 const result=spawnSync(command,args,{stdio:"inherit",shell:false,env:process.env});
 const check={command:[command,...args].join(" "),exitCode:result.status,
  durationMs:Date.now()-start};
 evidence.checks.push(check);
 if(result.error||result.status!==0){evidence.failure=String(result.error?.message||"Nonzero exit");break;}
}
if(evidence.checks.length===commands.length&&evidence.checks.every(x=>x.exitCode===0))
 evidence.overall="SOURCE_AND_BUILD_PASS";
evidence.completedAt=new Date().toISOString();
evidence.sha256=createHash("sha256").update(JSON.stringify(evidence.checks)).digest("hex");
mkdirSync("artifacts/agent-trading",{recursive:true});
writeFileSync("artifacts/agent-trading/validation.json",JSON.stringify(evidence,null,2)+"\n");
console.log("Agent trading gate:",evidence.overall);
if(evidence.overall!=="SOURCE_AND_BUILD_PASS")process.exitCode=1;
