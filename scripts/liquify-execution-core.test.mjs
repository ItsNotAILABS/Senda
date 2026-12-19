import test from "node:test";import assert from "node:assert/strict";
import {assertIntent,assertOrder,rawAmount,makeTicket,readTicket,hashBytes,chainOutcome,providerOutcome} from "../src/lib/liquify-execution-core.mjs";
const owner="6".repeat(44),inputMint="So11111111111111111111111111111111111111112",outputMint="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const secret="ab".repeat(32),now=1800000000000;
const request={owner,inputMint,outputMint,amount:"100000000",slippageBps:50,minimumOut:"1000"};
const body={...request,userId:"member-A",requestId:"real-request-123",outAmount:"1400",messageHash:"a".repeat(64),otherSignaturesHash:"b".repeat(64),feeBps:0,router:"metis"};
test("validates exact raw amounts with a u64 ceiling and finite slippage",()=>{
 assert.equal(rawAmount("18446744073709551615"),true);
 assert.equal(rawAmount("18446744073709551616"),false);
 assert.throws(()=>assertIntent({...request,outputMint:inputMint}),/INVALID_INTENT/);
 assert.throws(()=>assertIntent({...request,slippageBps:101}),/INVALID_INTENT/);
});
test("order rejects wrong mint, input amount, version, or insufficient output",()=>{
 const order={requestId:"real-request-123",transaction:"a".repeat(200),outAmount:"1400",router:"metis",feeBps:0,otherAmountThreshold:"1300",transactionVersion:0};
 assert.equal(assertOrder(order,request).outAmount,"1400");
 assert.throws(()=>assertOrder({...order,inAmount:"2"},request),/UNSAFE/);
 assert.throws(()=>assertOrder({...order,transactionVersion:1},request),/UNSAFE/);
 assert.throws(()=>assertOrder({...order,otherAmountThreshold:"900"},request),/UNSAFE/);
 assert.equal(hashBytes(new Uint8Array(64)).length,64);
});
test("HMAC binds session, order and short expiry; recovery allows read-only lookup",()=>{
 const ticket=makeTicket(body,secret,now);
 assert.equal(readTicket(ticket,secret,"member-A",{now:now+100}).requestId,"real-request-123");
 assert.throws(()=>readTicket(ticket,secret,"different-user",{now}),/UNAUTHORIZED/);
 assert.throws(()=>readTicket(ticket,secret,"member-A",{now:now+45001}),/EXPIRED/);
 assert.equal(readTicket(ticket,secret,"member-A",{now:now+45001,lookup:true}).router,"metis");
 assert.throws(()=>readTicket(ticket.slice(0,-3)+"xyz",secret,"member-A",{now}),/INVALID/);
});
test("provider response cannot certify chain finality",()=>{
 assert.equal(providerOutcome({status:"Success"}).status,"Success");
 assert.equal(chainOutcome(null).status,"pending");
 assert.equal(chainOutcome({slot:42,err:null,confirmationStatus:"processed"}).status,"pending");
 assert.equal(chainOutcome({slot:42,err:null,confirmationStatus:"confirmed"}).status,"confirmed");
 assert.equal(chainOutcome({slot:42,err:null,confirmationStatus:"finalized"}).status,"finalized");
});
test("a non-finalized RPC error cannot terminate recovery",()=>{
 const err={InstructionError:[0,"Custom"]};
 for(const confirmationStatus of ["processed","confirmed",null,undefined]){
  assert.deepEqual(chainOutcome({slot:42,err,confirmationStatus}),{status:"pending",slot:null});
 }
 assert.deepEqual(chainOutcome({slot:43,err:null,confirmationStatus:"finalized"}),{status:"finalized",slot:43});
 assert.deepEqual(chainOutcome({slot:44,err,confirmationStatus:"finalized"}),{status:"failed",slot:44});
});
