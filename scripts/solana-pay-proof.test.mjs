import test from "node:test";
import assert from "node:assert/strict";
import {verifySolanaPayReference,verifyRawUsdcReferenceTransaction} from "../services/senda-gateway/solana-pay-proof.mjs";
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const encode=bytes=>{
 let n=BigInt("0x"+Buffer.from(bytes).toString("hex")),out="";
 while(n>0n){out=alphabet[Number(n%58n)]+out;n/=58n;}
 let i=0;while(i<bytes.length&&bytes[i]===0)i++;
 return "1".repeat(i)+out;
};
const key=n=>encode(Buffer.alloc(32,n));
const reference=key(7),recipient=key(8),source=key(9),destination=key(10),payer=key(11);
const signature=encode(Buffer.alloc(64,12)),slot=91234,cents=2501,amount=25010000n;
const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TOKEN="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const genesis="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const rawInstruction=()=>{const bytes=Buffer.alloc(10);bytes[0]=12;bytes.writeBigUInt64LE(amount,1);bytes[9]=6;return encode(bytes);};
function fixture(mutate=x=>x){
 const tx={slot,transaction:{signatures:[signature],message:{
  header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:4},
  accountKeys:[payer,source,destination,USDC,recipient,reference,TOKEN],
  instructions:[{programIdIndex:6,accounts:[1,3,2,0,5],data:rawInstruction()}]
 }},meta:{err:null,preTokenBalances:[{accountIndex:2,mint:USDC,owner:recipient,programId:TOKEN,
  uiTokenAmount:{amount:"100",decimals:6}}],
 postTokenBalances:[{accountIndex:2,mint:USDC,owner:recipient,programId:TOKEN,
  uiTokenAmount:{amount:String(amount+100n),decimals:6}}]}};
 return mutate(tx)??tx;
}
const expected={reference,recipient,cents,signature,slot};
function rpcFixture({tx=fixture(),rows=[{signature,slot,err:null}],status={slot,err:null,confirmationStatus:"finalized"},wrongGenesis=false,fail=null}={}){
 const calls=[];
 const fetchImpl=async(_url,options)=>{
  const {method,params}=JSON.parse(options.body);calls.push({method,params});
  if(method===fail)throw Error("simulated upstream unavailable");
  const result=method==="getGenesisHash"?(wrongGenesis?"devnet-genesis":genesis):
   method==="getSignaturesForAddress"?rows:
   method==="getSignatureStatuses"?{value:params[0].map(()=>status)}:
   method==="getTransaction"?tx:null;
  return Response.json({jsonrpc:"2.0",id:1,result});
 };
 return {fetchImpl,calls};
}
const verify=tx=>verifyRawUsdcReferenceTransaction(tx,expected);
test("raw finalized classic SPL USDC transferChecked + exact reference + recipient deltas",()=>{
 const result=verify(fixture());
 assert.equal(result.state,"verified");assert.equal(result.receivedRaw,"25010000");
 assert.equal(result.verified,true);assert.equal(result.merchantCredited,false);
 assert.equal(result.invoiceSettled,false);assert.equal(result.financialExecution,false);
});
test("reference must be readonly, unique and on same transfer; unrelated instruction cannot verify",()=>{
 const separate=fixture(tx=>{tx.transaction.message.instructions[0].accounts.pop();
  tx.transaction.message.instructions.push({programIdIndex:6,accounts:[5],data:"1"});});
 assert.equal(verify(separate).verified,false);
 const writable=fixture(tx=>{tx.transaction.message.header.numReadonlyUnsignedAccounts=1;});
 assert.equal(verify(writable).code,"REFERENCE_MISSING_OR_NOT_READONLY");
 const duplicate=fixture(tx=>{tx.transaction.message.instructions.push({...tx.transaction.message.instructions[0]});});
 assert.equal(verify(duplicate).code,"AMBIGUOUS_MULTIPLE_TRANSFERS");
});
test("wrong recipient, amount, mint, signature, failed transaction and token decimals cannot verify",()=>{
 const mutated=[
  tx=>{tx.meta.postTokenBalances[0].owner=key(21);},
  tx=>{tx.meta.postTokenBalances[0].uiTokenAmount.amount=String(amount+200n);},
  tx=>{tx.transaction.message.instructions[0].accounts[1]=4;},
  tx=>{tx.transaction.signatures=[encode(Buffer.alloc(64,44))];},
  tx=>{tx.meta.err={InstructionError:[0,1]};},
  tx=>{tx.meta.preTokenBalances[0].uiTokenAmount.decimals=9;}
 ];
 for(const change of mutated)assert.equal(verify(fixture(change)).verified,false);
 assert.equal(verifyRawUsdcReferenceTransaction(fixture(),{...expected,cents:0}).verified,false);
});
test("read-only mainnet RPC path checks genesis, reference, finality, transaction and slot",async()=>{
 const r=rpcFixture(),proof=await verifySolanaPayReference(expected,{fetchImpl:r.fetchImpl});
 assert.equal(proof.verified,true);
 assert.deepEqual(r.calls.map(x=>x.method),["getGenesisHash","getSignaturesForAddress","getSignatureStatuses","getTransaction"]);
 assert.deepEqual(r.calls.at(-1).params,[signature,{encoding:"json",commitment:"finalized",maxSupportedTransactionVersion: 2}]);
});
test("pending, wrong cluster, failed, missing, mismatched signature and RPC outage fail closed",async()=>{
 const pending=rpcFixture({status:{slot,err:null,confirmationStatus:"confirmed"}});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:pending.fetchImpl})).state,"pending");
 assert.equal(pending.calls.some(x=>x.method==="getTransaction"),false);
 const wrong=rpcFixture({wrongGenesis:true});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:wrong.fetchImpl})).code,"WRONG_SOLANA_CLUSTER");
 assert.deepEqual(wrong.calls.map(x=>x.method),["getGenesisHash"]);
 const failed=rpcFixture({status:{slot,err:{InstructionError:[0,2]},confirmationStatus:"finalized"}});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:failed.fetchImpl})).verified,false);
 const empty=rpcFixture({rows:[]});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:empty.fetchImpl})).state,"not-found");
 const otherSignature=encode(Buffer.alloc(64,44));
 assert.equal((await verifySolanaPayReference({...expected,signature:otherSignature},{fetchImpl:rpcFixture().fetchImpl})).state,"not-found");
 const unavailable=rpcFixture({fail:"getTransaction"});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:unavailable.fetchImpl})).code,"SOLANA_RPC_UNAVAILABLE");
 const mismatch=rpcFixture({status:{slot:slot+1,err:null,confirmationStatus:"finalized"}});
 assert.equal((await verifySolanaPayReference(expected,{fetchImpl:mismatch.fetchImpl})).code,"CONFLICTING_RPC_SLOTS");
});
test("input rejection does not call public RPC",async()=>{
 const r=rpcFixture();
 const proof=await verifySolanaPayReference({...expected,reference:"invalid"},{fetchImpl:r.fetchImpl});
 assert.equal(proof.verified,false);assert.equal(r.calls.length,0);
});
