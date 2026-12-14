import test from "node:test";
import assert from "node:assert/strict";
import {dispatchService,scopeFor} from "../services/senda-gateway/core.mjs";
import {handleService} from "../services/senda-gateway/handler.mjs";
import {createSendaServicesClient} from "../services/senda-gateway/sdk/client.mjs";
const abc="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(buf){
 let n=BigInt("0x"+Buffer.from(buf).toString("hex")),s="";
 while(n>0n){s=abc[Number(n%58n)]+s;n/=58n;}
 let z=0;while(z<buf.length&&buf[z]===0)z++;
 return "1".repeat(z)+s;
}
const key=n=>base58(Buffer.alloc(32,n));
const signature=base58(Buffer.alloc(64,12));
const valid={to:key(8),cents:2501,reference:key(7),signature};
const env={SENDA_PAYMENT_PROOF_ENABLED:"true",SENDA_SOLANA_RPC_URL:"https://api.mainnet-beta.solana.com"};
test("dedicated payment verification scope and fail-closed activation",async()=>{
 assert.equal(scopeFor("payments.usdc.verify"),"payments:verify");
 assert.equal(scopeFor("payments.usdc.request"),"payments:prepare");
 await assert.rejects(dispatchService("payments.usdc.verify",valid,{env:{}}),x=>x.code==="PAYMENT_PROOF_NOT_CONFIGURED");
 await assert.rejects(dispatchService("payments.usdc.verify",{...valid,cents:0},{env}),x=>x.code==="INVALID_PAYMENT_AMOUNT");
 await assert.rejects(dispatchService("payments.usdc.verify",{...valid,unknown:true},{env}),x=>x.code==="UNSUPPORTED_INPUT");
 await assert.rejects(dispatchService("payments.usdc.verify",{...valid,signature:"x"},{env}),x=>x.code==="INVALID_TRANSACTION_SIGNATURE");
});
test("mainnet chain proof rejects conflicting genesis and cannot be marked settled",async()=>{
 const called=[];
 const out=await dispatchService("payments.usdc.verify",valid,{
  env,fetchImpl:async(url,opts)=>{
   assert.equal(url,env.SENDA_SOLANA_RPC_URL);
   called.push(JSON.parse(opts.body).method);
   return Response.json({jsonrpc:"2.0",id:1,result:"definitely-not-mainnet-genesis"});
  }
 });
 assert.deepEqual(called,["getGenesisHash"]);
 assert.equal(out.verified,false);assert.equal(out.code,"WRONG_SOLANA_CLUSTER");
 assert.equal(out.invoiceSettled,false);assert.equal(out.merchantCredited,false);
});
test("gateway refuses service token without payments:verify and does not dispatch",async()=>{
 const token="A".repeat(43),calls=[],sent=[];
 const query=async(sql,params)=>{
  calls.push({sql,params});
  if(sql.includes("senda_gateway_admit"))return [{tenant_id:null,result_code:"SCOPE_DENIED"}];
  throw Error("Unexpected SQL");
 };
 const req=new Request("https://senda.pocketnova.app/api/services",{
  method:"POST",
  headers:{authorization:"Bearer "+token,"content-type":"application/json"},
  body:JSON.stringify({action:"payments.usdc.verify",args:valid})
 });
 const result=await handleService(req,{env:{SENDA_SERVICES_ENABLED:"true",DATABASE_URL:"postgres://test"},
  queryFactory:async()=>query,dispatch:async()=>{sent.push("called");}});
 assert.equal(result.status,403);
 assert.deepEqual(sent,[]);
 assert.deepEqual(calls.map(x=>x.params[1]),["payments:verify"]);
});
test("SDK sends verification through server-to-server gateway with separate scope",async()=>{
 const token="B".repeat(43),called=[];
 const client=createSendaServicesClient({
  origin:"https://senda.pocketnova.app",serviceToken:token,
  fetchImpl:async(_url,opts)=>{
   const req=JSON.parse(opts.body);
   called.push(req);
   return Response.json({ok:true,schema:"senda.services.response.v1",action:req.action,
    financialExecution:false,data:{verified:false,invoiceSettled:false}});
  }
 });
 const out=await client.verifyUsdc(valid.to,valid.cents,valid.reference,valid.signature);
 assert.equal(out.verified,false);
 assert.equal(called[0].action,"payments.usdc.verify");
 assert.deepEqual(called[0].args,valid);
 await assert.rejects(client.call("wallet.sign"),/NOT_ALLOWED/);
});
