import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {once} from "node:events";
import {createActionsServer} from "./server.mjs";
const operatorToken="operator-token-long-enough-to-authenticate-actions";
const readToken="read-only-token-long-enough-to-authenticate-actions";
async function withServer(run){
 const root=await mkdtemp(join(tmpdir(),"senda-actions-http-"));
 const config={sendaRoot:root,parralaxRoot:root,receiptRoot:root,signingKey:"receipt-key-long-enough-for-test-authentication"};
 const server=createActionsServer({config,operatorToken,readToken,executor:async()=>({
  passed:true,exitCode:0,reason:"EXIT",outputBytes:0,outputSha256:"a".repeat(64)
 })});
 try{
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const port=server.address().port;
  const base="http://127.0.0.1:"+port;
  await run({base,config});
 }finally{await new Promise(resolve=>server.close(resolve));await rm(root,{recursive:true,force:true});}
}
const headers=key=>({authorization:"Bearer "+key,"content-type":"application/json"});
test("anonymous client gets no actions or receipts",()=>withServer(async({base})=>{
 const r=await fetch(base+"/v1/actions");assert.equal(r.status,401);
 const p=await fetch(base+"/v1/actions/run",{method:"POST",body:JSON.stringify({actionId:"senda-core"})});
 assert.equal(p.status,401);
}));
test("read-only token sees catalog but cannot start actions",()=>withServer(async({base})=>{
 const result=await fetch(base+"/v1/actions",{headers:headers(readToken)});
 assert.equal(result.status,200);
 const c=await result.json();assert.ok(c.actions.every(x=>!x.mayMoveMoney));
 const p=await fetch(base+"/v1/actions/run",{method:"POST",headers:headers(readToken),
  body:JSON.stringify({actionId:"senda-payment-contract"})});
 assert.equal(p.status,403);
}));
test("operator can launch catalog-only verification, then read authenticated receipt",()=>withServer(async({base})=>{
 const run=await fetch(base+"/v1/actions/run",{method:"POST",headers:headers(operatorToken),
  body:JSON.stringify({actionId:"senda-payment-contract"})});
 assert.equal(run.status,200);const result=await run.json();assert.equal(result.status,"PASSED");
 assert.equal(result.moneyMoved,false);
 const rec=await fetch(base+"/v1/receipts/"+result.runId,{headers:headers(readToken)});
 assert.equal(rec.status,200);const body=await rec.json();assert.equal(body.actionId,"senda-payment-contract");
 assert.equal(body.productionCertified,false);
}));
test("unrecognized command and privileged extra fields are rejected",()=>withServer(async({base})=>{
 const r=await fetch(base+"/v1/actions/run",{method:"POST",headers:headers(operatorToken),
  body:JSON.stringify({actionId:"bash -c curl evil.example"})});
 assert.equal(r.status,503);
 const q=await fetch(base+"/v1/actions/run",{method:"POST",headers:headers(operatorToken),
  body:JSON.stringify({actionId:"senda-core",command:"transfer"})});
 assert.equal(q.status,400);
}));
