/**
 * Bitso Business MXN withdrawal execution boundary.
 * Disabled until operator enables the specific licensed payout product.
 * Source: https://docs.bitso.com/bitso-payouts-funding/reference/createwithdrawal
 * Never call with agent/browser supplied approval flags or recipient data.
 */
import {createHmac} from "node:crypto";
const HOST=Object.freeze({stage:"https://api-stage.bitso.com",production:"https://api.bitso.com"});
const ROUTE="/v3/withdrawals";
const IDENT=/^[A-Za-z0-9_-]{8,40}$/;
const REMITTANCE=/^[A-Za-z0-9._:-]{1,64}$/;
export function validClabe(value){
 if(typeof value!=="string"||!/^[0-9]{18}$/.test(value)||value.startsWith("710"))return false;
 const weights=[3,7,1];
 let sum=0;
 for(let i=0;i<17;i++)sum+=(Number(value[i])*weights[i%3])%10;
 return Number(value[17])===(10-sum%10)%10;
}
export function pesosFromMinor(minor){
 if(typeof minor!=="string"||!/^[0-9]{1,11}$/.test(minor))throw Error("INVALID_MXN_MINOR_AMOUNT");
 const cents=BigInt(minor);
 if(cents<1n||cents>20000000000n)throw Error("MXN_AMOUNT_OUT_OF_LIMITS");
 return (cents/100n).toString()+"."+(cents%100n).toString().padStart(2,"0");
}
export function prepareMxnClabePayout(record,now=Date.now()){
 if(!record||!IDENT.test(record.transferId||"")||!IDENT.test(record.originId||"")||
   !validClabe(record.clabe)||typeof record.beneficiary!=="string"||
   !record.beneficiary.trim()||record.beneficiary.length>120||
   record.currency!=="MXN"||record.protocol!=="clabe"||
   record.verifiedProviderId!=="bitso-business"||record.approvalState!=="owner-authorized"||
   record.partnerEntitlementVerified!==true||record.complianceVerified!==true||
   record.beneficiaryVerified!==true||record.fundsReserved!==true||
   record.fxQuoteVerified!==true||record.disclosuresAcknowledged!==true||
   record.transferType!=="licensed-remittance"||
   !REMITTANCE.test(record.remittanceId||"")||
   typeof record.remittanceIssuerName!=="string"||!record.remittanceIssuerName.trim()||
   record.remittanceIssuerName.length>120||
   typeof record.remittanceForeignSp!=="string"||!record.remittanceForeignSp.trim()||
   record.remittanceForeignSp.length>120||
   !Number.isSafeInteger(record.quoteExpiresAtMs)||record.quoteExpiresAtMs<=now||
   record.quoteExpiresAtMs>now+3600000)
   throw Error("PAYOUT_NOT_AUTHORIZED");
 const amount=pesosFromMinor(record.amountMinor);
 const body={currency:"mxn",protocol:"clabe",amount,
  beneficiary:record.beneficiary.trim(),clabe:record.clabe,origin_id:record.originId,
  payment_type:"spei_incoming_remittance_type",
  remittance_id:record.remittanceId,
  remittance_issuer_name:record.remittanceIssuerName.trim(),
  remittance_foreign_sp:record.remittanceForeignSp.trim()};
 if(typeof record.rfc==="string"&&/^[A-Z&Ñ]{3,4}[0-9]{6}[A-Z0-9]{3}$/.test(record.rfc))
  body.rfc=record.rfc;
 if(typeof record.notesRef==="string"&&record.notesRef.length<=40)
  body.notes_ref=record.notesRef;
 return Object.freeze(body);
}
export function signBitsoPost({key,secret,nonce,jsonBody}){
 if(typeof key!=="string"||!key||typeof secret!=="string"||secret.length<32||
  !/^[0-9]{10,20}$/.test(String(nonce))||typeof jsonBody!=="string"||!jsonBody.startsWith("{"))
  throw Error("INVALID_BITSO_POST_AUTH");
 const digest=createHmac("sha256",secret).update(String(nonce)+"POST"+ROUTE+jsonBody).digest("hex");
 return "Bitso "+key+":"+nonce+":"+digest;
}
function redact(record,fingerprintKey){
 if(typeof fingerprintKey!=="string"||fingerprintKey.length<32)throw Error("FINGERPRINT_SECRET_REQUIRED");
 return {transferId:record.transferId,originId:record.originId,
  recipientFingerprint:createHmac("sha256",fingerprintKey).update(record.clabe).digest("hex").slice(0,20)};
}
export function createBitsoMxnPayoutService({
 environment="stage",key,secret,nonceFactory,loadAuthorizedTransfer,
 reserveIdempotency,recordSubmission,fetchImpl=globalThis.fetch,
 fingerprintKey,livePayoutEnabled=false,now=Date.now
}={}){
 if(!Object.hasOwn(HOST,environment)||typeof nonceFactory!=="function"||
  typeof loadAuthorizedTransfer!=="function"||typeof reserveIdempotency!=="function"||
  typeof recordSubmission!=="function"||typeof fetchImpl!=="function"||
  typeof fingerprintKey!=="string"||fingerprintKey.length<32)throw Error("PAYOUT_SERVICE_INCOMPLETE");
 if(environment==="production"&&livePayoutEnabled!==true)throw Error("PRODUCTION_BITSO_PAYOUTS_DISABLED");
 if(livePayoutEnabled!==true)throw Error("BITSO_PAYOUTS_DISABLED");
 return Object.freeze({
  async submit(transferId){
   if(!IDENT.test(transferId||""))throw Error("INVALID_TRANSFER_ID");
   // This must load a separately authenticated durable record; never accept
   // recipient/authorization objects from clients or research agents.
   const record=await loadAuthorizedTransfer(transferId);
   const body=prepareMxnClabePayout(record,now());
   if(record.transferId!==transferId)throw Error("TRANSFER_ID_MISMATCH");
   const reserved=await reserveIdempotency({transferId,originId:body.origin_id,
    recipientFingerprint:redact(record,fingerprintKey).recipientFingerprint});
   if(reserved!==true)return {status:"DUPLICATE_OR_IN_FLIGHT",transferId,submitted:false};
   // Durable attempt journal MUST be written before network submission.
   // If a process crashes after this marker, reconcile origin_id. Never blind retry.
   await recordSubmission({...redact(record,fingerprintKey),status:"SUBMISSION_STARTED",
    submitted:false,verifiedDelivered:false,retryAllowed:false});
   const serialized=JSON.stringify(body);
   let outcome;
   try{
    const response=await fetchImpl(HOST[environment]+ROUTE,{
     method:"POST",headers:{
      "Authorization":signBitsoPost({key,secret,nonce:nonceFactory(),jsonBody:serialized}),
      "Content-Type":"application/json","Accept":"application/json"},
     body:serialized,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)
    });
    const payload=await response.json();
    if(!response.ok||payload?.success!==true||!payload.payload||
      typeof payload.payload!=="object"||Array.isArray(payload.payload)||
      typeof payload.payload.wid!=="string"||!payload.payload.wid.trim()){
     outcome={status:"PROVIDER_REJECTED_OR_UNKNOWN",submitted:true,providerHttpStatus:response.status};
    }else{
     // Even provider "complete" needs independent read-back and reconciliation.
     outcome={status:"PROVIDER_ACCEPTED_PENDING_RECONCILIATION",submitted:true,
      providerWithdrawalId:payload.payload.wid,providerStatus:String(payload.payload.status||"unknown").slice(0,40)};
    }
   }catch{
    // A timeout after POST may mean money moved. Never retry blindly.
    outcome={status:"SUBMISSION_OUTCOME_UNCERTAIN",submitted:true,retryAllowed:false};
   }
   await recordSubmission({...redact(record,fingerprintKey),...outcome,verifiedDelivered:false});
   return {...outcome,transferId,verifiedDelivered:false};
  }
 });
}
