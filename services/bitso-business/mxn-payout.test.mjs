import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {validClabe,pesosFromMinor,prepareMxnClabePayout,
 signBitsoPost,createBitsoMxnPayoutService} from "./mxn-payout.mjs";
const now=1800000000000;
const transferId="transfer-xyz-123";
const exampleClabe="646180110400000007";
const record={transferId,originId:"senda-abc-987",
 remittanceId:"remittance-abc-987",remittanceIssuerName:"Jane Smith",
 remittanceForeignSp:"Authorized U.S. Remittance Partner",
 clabe:exampleClabe,beneficiary:"Juan Perez",currency:"MXN",protocol:"clabe",
 verifiedProviderId:"bitso-business",approvalState:"owner-authorized",
 partnerEntitlementVerified:true,complianceVerified:true,
 beneficiaryVerified:true,fundsReserved:true,fxQuoteVerified:true,
 disclosuresAcknowledged:true,transferType:"licensed-remittance",
 quoteExpiresAtMs:now+60000,amountMinor:"5000"};
const key="bitso-test-key",secret="a".repeat(48),fingerprintKey="local-test-payout-fingerprint-secret-2026";
function make(options={}){const ledger=[],calls=[];let reservations=0;
 const service=createBitsoMxnPayoutService({
  environment:"stage",key,secret,fingerprintKey,now:()=>now,livePayoutEnabled:true,
  nonceFactory:()=>String(1800000000000+reservations),
  loadAuthorizedTransfer:async()=>options.record||record,
  reserveIdempotency:async()=>{reservations++;return options.allowReserve===false?false:true},
  recordSubmission:async x=>ledger.push(x),
  fetchImpl:async (url,request)=>{
   calls.push({url,request});
   if(options.throwTransport)throw Error("CONNECTION_TIMED_OUT");
   return {ok:options.httpFail!==true,status:options.httpFail?400:200,
    json:async()=>options.httpFail?{success:false}:{success:true,payload:{wid:"withdrawal-123",status:"pending"}}};
  }});
 return {service,ledger,calls};}
test("validates 18 digit CLABE checksum and Nvio restriction",()=>{
 assert.equal(validClabe(exampleClabe),true);
 assert.equal(validClabe(exampleClabe.slice(0,17)+"8"),false);
 assert.equal(validClabe("710969000000326856"),false);
});
test("money amount uses decimal strings, without floating point error",()=>{
 assert.equal(pesosFromMinor("1"),"0.01");
 assert.equal(pesosFromMinor("5000"),"50.00");
 assert.equal(pesosFromMinor("20000000000"),"200000000.00");
 assert.throws(()=>pesosFromMinor("20000000001"));
 assert.throws(()=>pesosFromMinor("-1"));
});
test("request uses Bitso taxonomy and exact signed JSON body",async()=>{
 const {service,calls,ledger}=make();
 const result=await service.submit(transferId);
 assert.equal(result.status,"PROVIDER_ACCEPTED_PENDING_RECONCILIATION");
 assert.equal(result.verifiedDelivered,false);
 assert.equal(calls.length,1);assert.equal(ledger.length,2);
 assert.equal(calls[0].url,"https://api-stage.bitso.com/v3/withdrawals");
 const body=JSON.parse(calls[0].request.body);
 assert.deepEqual(body,{currency:"mxn",protocol:"clabe",amount:"50.00",
  beneficiary:"Juan Perez",clabe:exampleClabe,origin_id:"senda-abc-987",
  payment_type:"spei_incoming_remittance_type",remittance_id:"remittance-abc-987",
  remittance_issuer_name:"Jane Smith",remittance_foreign_sp:"Authorized U.S. Remittance Partner"});
 const signed=calls[0].request.headers.Authorization;
 const expected="Bitso "+key+":1800000000001:"+
  createHmac("sha256",secret).update("1800000000001POST/v3/withdrawals"+calls[0].request.body).digest("hex");
 assert.equal(signed,expected);
});
test("duplicate reservation never makes an HTTP payout",async()=>{
 const {service,calls}=make({allowReserve:false});
 const result=await service.submit(transferId);
 assert.equal(result.status,"DUPLICATE_OR_IN_FLIGHT");
 assert.equal(calls.length,0);
});
test("a transport timeout is outcome-uncertain and cannot auto retry",async()=>{
 const {service,ledger}=make({throwTransport:true});
 const result=await service.submit(transferId);
 assert.equal(result.status,"SUBMISSION_OUTCOME_UNCERTAIN");
 assert.equal(result.retryAllowed,false);
 assert.equal(ledger.at(-1).verifiedDelivered,false);
});
test("denies unauthorized or expired outbound requests",async()=>{
 for(const patch of [{approvalState:"agent-self-approved"},{fundsReserved:false},
  {partnerEntitlementVerified:false},{quoteExpiresAtMs:now-100},{clabe:"111"},
  {remittanceId:""},{remittanceIssuerName:""},{remittanceForeignSp:""}]){
  const {service,calls}=make({record:{...record,...patch}});
  await assert.rejects(()=>service.submit(transferId));
  assert.equal(calls.length,0);
 }
});
test("no payout module can be used without explicit entitlement flag",()=>{
 assert.throws(()=>createBitsoMxnPayoutService({
  environment:"production",key,secret,fingerprintKey,livePayoutEnabled:false,
  nonceFactory:()=>String(now),loadAuthorizedTransfer:async()=>record,
  reserveIdempotency:async()=>true,recordSubmission:async()=>{}
 }));
});
test("signature constructor refuses bad monotonic nonces",()=>{
 assert.throws(()=>signBitsoPost({key,secret,nonce:"foo",jsonBody:"{}"}));
});
