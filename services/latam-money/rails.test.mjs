import test from "node:test";
import assert from "node:assert/strict";
import {listCorridors,inspectTransferQuote} from "./rails.mjs";
const now=1800000000000;
const entitlement={providerId:"bitso-business",verifiedByLicensedPartner:true,
 corridors:["us-mx-spei"],kycKybAccepted:true,amlProgramApproved:true};
const customer={senderScreened:true,beneficiaryScreened:true,userConsentVerified:true};
const transferId="transfer-test-01";
const quote={corridorId:"us-mx-spei",transferId,quoteId:"quote-test-01",
 providerReference:"provider-test-01",currency:"MXN",sourceCurrency:"USD",
 verifiedByProviderAdapter:true,executable:true,expiresAtMs:now+180000,
 sourceMinor:"10000",recipientMinor:"180000",providerFeeMinor:"120",otherFeeMinor:"0",
 disclosureAcceptedByCustomer:true,feesDisclosed:true,rateDisclosed:true,
 deliveryEstimateDisclosed:true,refundRulesDisclosed:true};
test("corridor catalog explicitly shows unconnected bank providers",()=>{
 const mx=listCorridors({from:"US",to:"MX"});
 assert.equal(mx.length,3);
 assert.ok(mx.every(x=>x.payoutConnected===false&&x.providerQuoteAvailable===false));
 assert.ok(listCorridors().some(x=>x.id==="us-us-fednow"));
 assert.ok(listCorridors().some(x=>x.id==="us-br-pix"));
});
test("fully evidenced request remains review only, never submission",()=>{
 const result=inspectTransferQuote({corridorId:"us-mx-spei",transferId,quote,entitlement,customer},now);
 assert.equal(result.status,"REVIEW_REQUIRED");assert.equal(result.canSubmit,false);
 assert.equal(result.requiresIndependentApproval,true);
});
test("missing authorization, screening, verified quote, or disclosure fails closed",()=>{
 for(const patch of [
 {entitlement:{...entitlement,verifiedByLicensedPartner:false}},
 {entitlement:{...entitlement,corridors:[]}},
 {customer:{...customer,beneficiaryScreened:false}},
 {customer:{...customer,userConsentVerified:false}},
 {quote:{...quote,executable:false}},
 {quote:{...quote,verifiedByProviderAdapter:false}},
 {quote:{...quote,expiresAtMs:now-1}},
 {quote:{...quote,quoteId:"INVALID"}},
 {quote:{...quote,feesDisclosed:false}},
 {quote:{...quote,sourceMinor:"-1"}},
 {quote:{...quote,recipientMinor:"0"}}
 ]){
  const result=inspectTransferQuote({corridorId:"us-mx-spei",transferId,quote,entitlement,customer,...patch},now);
  assert.equal(result.status,"BLOCKED");
 }
});
test("a native USDC wallet transfer does not masquerade as MXN bank payout",()=>{
 const result=inspectTransferQuote({corridorId:"wallet-usdc",transferId,quote,entitlement,customer},now);
 assert.equal(result.status,"BLOCKED");assert.ok(result.reasons.includes("USE_WALLET_SIGNED_PATH"));
});
