import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,mkdir} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {ACTIONS,listActions,runAction,readActionReceipt,verifyReceipt} from "./core.mjs";
const key="independent-actions-receipt-secret-key-for-unit-tests";
async function withDirs(run){
 const root=await mkdtemp(join(tmpdir(),"senda-action-"));
 const config={sendaRoot:root,parralaxRoot:root,receiptRoot:root,signingKey:key};
 try{return await run(config)}finally{await rm(root,{recursive:true,force:true})}
}
test("catalog does not contain arbitrary shell or payout commands",()=>{
 assert.ok(listActions().length>=3);
 assert.ok(listActions().every(x=>x.mayMoveMoney===false));
 assert.ok(!JSON.stringify(ACTIONS).includes("sendTransaction"));
});
test("allowlisted action yields a verifiable signed receipt",async()=>withDirs(async config=>{
 let count=0;
 const receipt=await runAction(config,{actionId:"senda-payment-contract",requestedBy:"test-operator",
  executor:async ({command,args,cwd})=>{
   count++;assert.equal(command,"node");assert.equal(cwd,config.sendaRoot);
   assert.deepEqual(args.slice(0,1),["--test"]);
   return {passed:true,exitCode:0,reason:"EXIT",outputBytes:0,outputSha256:"a".repeat(64)};
  }});
 assert.equal(count,1);assert.equal(receipt.status,"PASSED");assert.equal(receipt.productionCertified,false);
 assert.equal(receipt.moneyMoved,false);assert.equal(verifyReceipt(receipt,key),true);
 const stored=await readActionReceipt(config,receipt.runId);
 assert.equal(stored.signature,receipt.signature);
 assert.equal(verifyReceipt({...receipt,status:"FAILED"},key),false);
}));
test("failed build stops subsequent checks and stores FAIL",async()=>withDirs(async config=>{
 let calls=0;
 const receipt=await runAction(config,{actionId:"senda-core",executor:async()=>{
  calls++;return {passed:false,exitCode:1,reason:"EXIT",outputBytes:0,outputSha256:""};
 }});
 assert.equal(calls,1);assert.equal(receipt.status,"FAILED");
 assert.equal((await readActionReceipt(config,receipt.runId)).status,"FAILED");
}));
test("unknown action and missing PARRALAX checkout are rejected",async()=>withDirs(async config=>{
 await assert.rejects(runAction(config,{actionId:"rm -rf /"}),/UNKNOWN_ACTION/);
 await assert.rejects(runAction({...config,parralaxRoot:undefined},{actionId:"parralax-risk"}),/PARRALAX_ROOT_REQUIRED/);
}));
test("workspace lock refuses parallel verification in same workspace",async()=>withDirs(async config=>{
 let release;
 const gate=new Promise(resolve=>{release=resolve});
 let entered;
 const reached=new Promise(resolve=>{entered=resolve});
 const running=runAction(config,{actionId:"senda-payment-contract",executor:async()=>{entered();await gate;return {passed:true,exitCode:0}}});
 await reached;
 await assert.rejects(runAction(config,{actionId:"senda-payment-contract",executor:async()=>({passed:true})}),/WORKSPACE_BUSY/);
 release();await running;
}));
