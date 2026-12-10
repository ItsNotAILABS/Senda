/** Senda Actions: independent, allowlisted test/build workbench. Never a transaction signer. */
import {spawn} from "node:child_process";
import {createHash,createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import {mkdir,readFile,rename,rm,writeFile} from "node:fs/promises";
import {resolve,join} from "node:path";
const TASKS=Object.freeze({
 "money-contract":[["node","--test","services/latam-money/rails.test.mjs","services/bitso-business/mxn-payout.test.mjs"]],
 "money-build":[["npm","run","typecheck"],["npm","run","build:dev"]],
 "app-test":[["npm","test"],["npm","run","typecheck"]],
 "app-build":[["npm","run","build:dev"]],
 "parralax-risk":[["node","services/agent-trading/validate.mjs"]]
});
export const ACTIONS=Object.freeze({
 "senda-money":{workspace:"senda",tasks:["money-contract","money-build"]},
 "senda-core":{workspace:"senda",tasks:["app-test","app-build"]},
 "senda-payment-contract":{workspace:"senda",tasks:["money-contract"]},
 "parralax-risk":{workspace:"parralax",tasks:["parralax-risk"]}
});
export function listActions(){return Object.entries(ACTIONS).map(([id,x])=>({id,workspace:x.workspace,tasks:x.tasks,mayMoveMoney:false}));}
function checkConfig(c){
 if(!c||typeof c.signingKey!=="string"||Buffer.byteLength(c.signingKey)<32||
  typeof c.sendaRoot!=="string"||!c.sendaRoot.startsWith("/")||
  typeof c.receiptRoot!=="string"||!c.receiptRoot.startsWith("/"))
  throw Error("SENDA_ACTIONS_SECURE_CONFIG_REQUIRED");
}
function hex(x){return createHash("sha256").update(x).digest("hex");}
function sign(row,key){return createHmac("sha256",key).update(JSON.stringify(row)).digest("hex");}
export function verifyReceipt(row,key){
 if(!row||typeof key!=="string"||key.length<32||!/^[a-f0-9]{64}$/.test(row.signature||""))return false;
 const {signature,...unsigned}=row,expected=Buffer.from(sign(unsigned,key),"hex");
 return timingSafeEqual(expected,Buffer.from(signature,"hex"));
}
export async function executeCommand({command,args,cwd,timeoutMs=120000}){
 if(!["node","npm"].includes(command)||!Array.isArray(args)||args.some(x=>typeof x!=="string"))throw Error("COMMAND_NOT_ALLOWED");
 // Never leak production payment API keys, wallet secrets or DB passwords
 // into a verification subprocess. Only technical runtime variables survive.
 const inherited=["PATH","HOME","TMPDIR","TMP","LANG","LC_ALL","TZ","SYSTEMROOT"];
 const cleanEnv=Object.fromEntries(inherited.filter(k=>typeof process.env[k]==="string").map(k=>[k,process.env[k]]));
 const bin=command==="node"?process.execPath:"npm";
 return new Promise(resolveResult=>{
  const child=spawn(bin,args,{cwd,shell:false,stdio:["ignore","pipe","pipe"],env:{...cleanEnv,CI:"true",NODE_ENV:"test",SENDA_ACTIONS_MODE:"verify-only",
    DATABASE_URL:"",SENDA_SETTLEMENT_PROVIDER:"",SENDA_SETTLEMENT_WEBHOOK_SECRET:""}});
  let bytes=0;
  const digest=createHash("sha256");
  for(const stream of [child.stdout,child.stderr])stream.on("data",buf=>{
   bytes+=buf.length;digest.update(buf);
  });
  let done=false;
  function finish(code,reason){
   if(done)return;done=true;clearTimeout(timer);
   resolveResult({passed:code===0&&reason==="EXIT",exitCode:Number.isInteger(code)?code:null,reason,
    outputBytes:bytes,outputSha256:digest.digest("hex")});
  }
  const timer=setTimeout(()=>{child.kill("SIGKILL");finish(null,"TIMEOUT")},timeoutMs);
  child.on("error",()=>finish(null,"SPAWN_ERROR"));
  child.on("close",code=>finish(code,"EXIT"));
 });
}
export async function readActionReceipt(config,runId){
 checkConfig(config);
 if(!/^[a-f0-9-]{36}$/.test(runId||""))throw Error("BAD_RECEIPT_ID");
 const data=JSON.parse(await readFile(join(resolve(config.receiptRoot),"receipts",runId+".json"),"utf8"));
 if(!verifyReceipt(data,config.signingKey))throw Error("RECEIPT_AUTHENTICATION_FAILED");
 return data;
}
export async function runAction(config,{actionId,requestedBy="operator",executor=executeCommand,timeoutMs=120000}={}){
 checkConfig(config);
 if(!Object.hasOwn(ACTIONS,actionId||""))throw Error("UNKNOWN_ACTION");
 if(!/^[A-Za-z0-9._:@-]{1,128}$/.test(requestedBy)||!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>300000)throw Error("INVALID_ACTOR_OR_TIMEOUT");
 const item=ACTIONS[actionId];
 if(item.workspace==="parralax"&&(!config.parralaxRoot||!config.parralaxRoot.startsWith("/")))throw Error("PARRALAX_ROOT_REQUIRED");
 const cwd=resolve(item.workspace==="senda"?config.sendaRoot:config.parralaxRoot);
 const home=resolve(config.receiptRoot),lock=join(home,"locks",item.workspace);
 await mkdir(join(home,"locks"),{recursive:true,mode:0o700});
 try{await mkdir(lock)}catch{throw Error("WORKSPACE_BUSY")}
 const checks=[],runId=randomUUID(),startedAt=new Date().toISOString();
 try{
  outer:for(const task of item.tasks){
   for(const [command,...args] of TASKS[task]){
    const result=await executor({command,args,cwd,timeoutMs});
    checks.push({task,command,args,passed:result.passed===true,exitCode:result.exitCode??null,
      reason:result.reason||"UNKNOWN",outputBytes:result.outputBytes??0,outputSha256:result.outputSha256||null});
    if(result.passed!==true)break outer;
   }
  }
  const expected=item.tasks.reduce((n,t)=>n+TASKS[t].length,0);
  const data={schema:"senda.actions.receipt.v1",runId,actionId,requestedBy,startedAt,
   completedAt:new Date().toISOString(),workspace:item.workspace,
   status:checks.length===expected&&checks.every(x=>x.passed)?"PASSED":"FAILED",
   checks,moneyMoved:false,productionCertified:false};
  const signed={...data,signature:sign(data,config.signingKey)};
  const dir=join(home,"receipts");await mkdir(dir,{recursive:true,mode:0o700});
  const file=join(dir,runId+".json"),temp=file+"."+randomUUID()+".tmp";
  await writeFile(temp,JSON.stringify(signed,null,2)+"\n",{mode:0o600,flag:"wx"});
  await rename(temp,file);
  return signed;
 }finally{await rm(lock,{recursive:true,force:true})}
}