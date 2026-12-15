import test from "node:test";
import assert from "node:assert/strict";
import {dispatchService,scopeFor} from "../services/senda-gateway/core.mjs";
import {handleService} from "../services/senda-gateway/handler.mjs";
import {createSendaServicesClient} from "../services/senda-gateway/sdk/client.mjs";

const ABC="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes){
 let n=BigInt("0x"+bytes.toString("hex")),out="";
 while(n>0n){out=ABC[Number(n%58n)]+out;n/=58n;}
 let i=0;while(i<bytes.length&&bytes[i]===0)i++;
 return "1".repeat(i)+out;
}
const key=n=>base58(Buffer.alloc(32,n));
const proofInput={signature:base58(Buffer.alloc(64,12)),recipient:key(8),reference:key(7),cents:2501};
const env={SENDA_PAYMENT_PROOF_ENABLED:"true",SENDA_FINTECH_SOLANA_RPC:"https://rpc.example"};

test("strict proof has distinct scoped non-executing action",async()=>{
 assert.equal(scopeFor("payments.usdc.proof"),"payments:verify");
 assert.equal(scopeFor("payments.usdc.request"),"payments:prepare");
 assert.equal(scopeFor("payments.invoice.reconcile"),"invoices:reconcile");
 await assert.rejects(dispatchService("payments.usdc.proof",proofInput,{env:{}}),e=>e.code==="PAYMENT_PROOF_NOT_CONFIGURED");
 await assert.rejects(dispatchService("payments.usdc.proof",{...proofInput,cents:0},{env}),e=>e.code==="INVALID_PAYMENT_PROOF");
 await assert.rejects(dispatchService("payments.usdc.proof",{...proofInput,secret:"bad"},{env}),e=>e.code==="INVALID_PAYMENT_PROOF");
 await assert.rejects(dispatchService("payments.usdc.proof",{...proofInput,signature:"bad"},{env}),e=>e.code==="INVALID_PAYMENT_PROOF");
});
test("wrong-chain proof remains read-only and does not assert settled invoice",async()=>{
 const requests=[];
 const out=await dispatchService("payments.usdc.proof",proofInput,{
  env,fetchImpl:async(url,opt)=>{
   assert.equal(url,env.SENDA_FINTECH_SOLANA_RPC);
   requests.push(JSON.parse(opt.body).method);
   return Response.json({jsonrpc:"2.0",id:1,result:"wrong-genesis"});
  }
 });
 assert.deepEqual(requests,["getGenesisHash"]);
 assert.equal(out.verified,false);
 assert.equal(out.code,"WRONG_SOLANA_CLUSTER");
 assert.equal(out.invoiceSettled,false);
 assert.equal(out.financialExecution,false);
});
test("authenticated gateway rejects service key missing payments:verify before RPC",async()=>{
 const calls=[],token="A".repeat(43);
 const request=new Request("https://senda.pocketnova.app/api/services",{
  method:"POST",
  headers:{"content-type":"application/json",authorization:"Bearer "+token},
  body:JSON.stringify({action:"payments.usdc.proof",args:proofInput})
 });
 const response=await handleService(request,{env:{SENDA_SERVICES_ENABLED:"true",DATABASE_URL:"postgres://test"},
  queryFactory:async()=>async(sql,params)=>{
   calls.push({sql,params});
   if(sql.includes("senda_gateway_admit"))return [{tenant_id:null,result_code:"SCOPE_DENIED"}];
   throw Error("Unexpected SQL");
  },dispatch:async()=>{throw Error("Must not call dispatcher");}});
 assert.equal(response.status,403);
 assert.equal((await response.json()).code,"SCOPE_DENIED");
 assert.deepEqual(calls.map(c=>c.params[1]),["payments:verify"]);
});
test("SDK exposes proof and keeps financial execution false",async()=>{
 const seen=[];
 const sdk=createSendaServicesClient({origin:"https://senda.pocketnova.app",serviceToken:"B".repeat(43),
  fetchImpl:async(_url,options)=>{
   const x=JSON.parse(options.body);seen.push(x);
   return Response.json({ok:true,schema:"senda.services.response.v1",
    action:x.action,financialExecution:false,data:{verified:false,invoiceSettled:false}});
  }});
 const out=await sdk.proofUsdc(proofInput);
 assert.equal(out.verified,false);
 assert.deepEqual(seen,[{action:"payments.usdc.proof",args:proofInput}]);
 await assert.rejects(sdk.call("wallet.sign"),/NOT_ALLOWED/);
});
