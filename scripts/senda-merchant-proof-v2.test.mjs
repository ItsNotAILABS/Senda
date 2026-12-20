import test from "node:test";
import assert from "node:assert/strict";
import {merchant} from "../services/senda-gateway/merchant.mjs";
const ABC="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function encode(bytes){
 let n=BigInt("0x"+Buffer.from(bytes).toString("hex")),out="";
 while(n>0n){out=ABC[Number(n%58n)]+out;n/=58n;}
 let z=0;while(z<bytes.length&&bytes[z]===0)z++;
 return "1".repeat(z)+out;
}
const key=x=>encode(Buffer.alloc(32,x)),sig=encode(Buffer.alloc(64,7));
const MINT="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TOKEN="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const GENESIS="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const row={invoiceId:"invoice-12345",recipient:key(6),reference:key(8),cents:100,signature:null};
const principal={scope:"invoices:reconcile",keyHash:"a".repeat(64)};
function fixture(){
 const d=Buffer.alloc(10);d[0]=12;d.writeBigUInt64LE(1000000n,1);d[9]=6;
 return {slot:42,transaction:{signatures:[sig],message:{
  accountKeys:[key(1),key(2),key(3),MINT,TOKEN,row.reference],
  header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:3},
  instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:encode(d)}]
 }},meta:{err:null,
  preTokenBalances:[{accountIndex:2,owner:row.recipient,mint:MINT,uiTokenAmount:{amount:"10",decimals:6}}],
  postTokenBalances:[{accountIndex:2,owner:row.recipient,mint:MINT,uiTokenAmount:{amount:"1000010",decimals:6}}]
 }};
}
function setup({strong=true,finalized=true,wrongCluster=false,modify=x=>x}={}){
 let writes=0,reads=0,queries=[];
 const tx=modify(fixture());
 const query=async(_sql,params)=>{
  queries.push(params);
  if(params[1]==="reconcile-read")return [{invoice:row}];
  if(params[1]==="reconcile"){writes++;return [{invoice:{...row,signature:sig,slot:"42"}}];}
  throw Error("Unexpected merchant database operation");
 };
 let gen=0;
 const request=async(_url,options)=>{
  const q=JSON.parse(options.body);
  reads++;
  let result;
  switch(q.method){
   case "getGenesisHash":gen++;result=wrongCluster&&gen>1?"devnet-genesis":GENESIS;break;
   case "getSignaturesForAddress":
    assert.equal(q.params[0],row.reference);
    result=[{slot:42,signature:sig,err:null}];break;
   case "getSignatureStatuses":
    result={value:[{slot:42,err:null,confirmationStatus:finalized?"finalized":"confirmed"}]};break;
   case "getTransaction":result=tx;break;
   default:throw Error("Unexpected blockchain RPC "+q.method);
  }
  return Response.json({jsonrpc:"2.0",id:q.id,result});
 };
 const env={SENDA_MERCHANT_ENABLED:"true",SENDA_FINTECH_SOLANA_RPC:"https://rpc.example",
  SENDA_MERCHANT_PROOF_V2_ENABLED:strong?"true":"false",
  SENDA_PAYMENT_PROOF_ENABLED:"true"};
 return {options:{env,principal,query,request},writes:()=>writes,reads:()=>reads,queries};
}
const command={invoiceId:row.invoiceId,signature:sig};
test("merchant requires independent finalized reference evidence with stored immutable invoice terms",async()=>{
 const s=setup();
 const result=await merchant("payments.invoice.reconcile",command,s.options);
 assert.equal(result.status,"reconciled");
 assert.equal(result.financialExecution,false);
 assert.equal(s.writes(),1);
 assert.equal(s.reads(),6); // legacy genesis+transaction, strong genesis+reference+statuses+transaction
 assert.deepEqual(s.queries.filter(x=>x[1]==="reconcile").map(x=>x.slice(2)),
  [[row.invoiceId,row.recipient,row.cents,row.reference,sig,"42"]]);
});
test("confirmations below finalized never write merchant settlement",async()=>{
 const s=setup({finalized:false});
 const result=await merchant("payments.invoice.reconcile",command,s.options);
 assert.equal(result.status,"awaiting-payment");
 assert.equal(result.verification,"PENDING_FINALITY");
 assert.equal(s.writes(),0);
});
test("wrong chain on second proof, mismatched balances and reference cannot write",async()=>{
 const wrong=setup({wrongCluster:true});
 const x=await merchant("payments.invoice.reconcile",command,wrong.options);
 assert.equal(x.verification,"WRONG_SOLANA_CLUSTER");
 assert.equal(wrong.writes(),0);
 const different=setup({modify:tx=>{tx.meta.postTokenBalances[0].uiTokenAmount.amount="1000020";return tx;}});
 const y=await merchant("payments.invoice.reconcile",command,different.options);
 assert.equal(y.status,"awaiting-payment");assert.equal(different.writes(),0);
});
test("strict gate can be disabled without breaking existing reference accounting path",async()=>{
 const s=setup({strong:false});
 const result=await merchant("payments.invoice.reconcile",command,s.options);
 assert.equal(result.status,"reconciled");
 assert.equal(s.writes(),1);
 assert.equal(s.reads(),2);
});
test("strict gate fails closed when feature lacks configured provider",async()=>{
 const s=setup();s.options.env.SENDA_PAYMENT_PROOF_ENABLED="false";
 await assert.rejects(merchant("payments.invoice.reconcile",command,s.options),
  e=>e.code==="CHAIN_REFERENCE_PROOF_NOT_CONFIGURED");
 assert.equal(s.writes(),0);
});
