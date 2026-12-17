/**
 * SENDA Service Exchange Protocol v1 (SXP).
 * Portable signed evidence, not an escrow, payment authorization or execution engine.
 * The wallet/agent key is never held by this module. All messages are domain-separated.
 */
import {fromBase58,toBase58,verifyWalletEd25519} from "../ed25519-wallet.mjs";

export const VERSION="senda.service-exchange.v1";
export const NETWORK="solana-mainnet";
export const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const DAY=86400000;
const HEX=/^[0-9a-f]{64}$/;
const ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const enc=new TextEncoder();
const fail=code=>{throw Object.assign(new Error(code),{code});};
const exact=(o,keys)=>{
 if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).length!==keys.length||
    !keys.every(k=>Object.hasOwn(o,k)))fail("SXP_INVALID_FIELDS");
 return o;
};
const id=x=>typeof x==="string"&&ID.test(x)&&!/[^A-Za-z0-9._:-]/.test(x);
const hex=x=>typeof x==="string"&&x.length===64&&HEX.test(x);
const time=x=>Number.isSafeInteger(x)&&x>0;
function base58(x,n){
 try{const bytes=fromBase58(x);if(bytes.length!==n||toBase58(bytes)!==x)throw Error();return bytes;}
 catch{fail("SXP_INVALID_KEY_OR_SIGNATURE");}
}
const OFFER=["tenant","nonce","buyer","provider","recipient","service","artifactSha256","inputSha256","priceCents","issuedAt","acceptBy","deliverBy"];
const ACCEPT=["offerId","acceptedAt"];
const DELIVERY=["acceptanceId","outputSha256","evidenceSha256","deliveredAt"];
const DECISION=["deliveryId","decision","decidedAt"];
const FIELDS={offer:OFFER,acceptance:ACCEPT,delivery:DELIVERY,decision:DECISION};

function validate(phase,value){
 if(!Object.hasOwn(FIELDS,phase))fail("SXP_UNKNOWN_PHASE");
 const v=exact(value,FIELDS[phase]);
 if(phase==="offer"){
  if(!id(v.tenant)||!hex(v.nonce)||!id(v.service)||!hex(v.artifactSha256)||!hex(v.inputSha256)||
     !Number.isSafeInteger(v.priceCents)||v.priceCents<0||v.priceCents>1000000||
     ![v.issuedAt,v.acceptBy,v.deliverBy].every(time)||v.acceptBy<=v.issuedAt||
     v.acceptBy-v.issuedAt>7*DAY||v.deliverBy<=v.acceptBy||v.deliverBy-v.acceptBy>30*DAY)
   fail("SXP_INVALID_OFFER");
  for(const k of ["buyer","provider","recipient"])base58(v[k],32);
  if(v.buyer===v.provider)fail("SXP_SELF_AGREEMENT");
 }else if(phase==="acceptance"){
  if(!hex(v.offerId)||!time(v.acceptedAt))fail("SXP_INVALID_ACCEPTANCE");
 }else if(phase==="delivery"){
  if(!hex(v.acceptanceId)||!hex(v.outputSha256)||!hex(v.evidenceSha256)||!time(v.deliveredAt))
   fail("SXP_INVALID_DELIVERY");
 }else if(!hex(v.deliveryId)||!["accepted","disputed"].includes(v.decision)||!time(v.decidedAt)){
  fail("SXP_INVALID_DECISION");
 }
 return v;
}

/** Fixed-position JSON arrays (no unordered object serialization, floats or unicode IDs).
 * These exact UTF-8 bytes are provided to the external Ed25519 message signer.
 */
export function signingBytes(phase,value){
 const v=validate(phase,value);
 return enc.encode(JSON.stringify([VERSION,phase,NETWORK,USDC,...FIELDS[phase].map(k=>v[k])]));
}
async function digest(bytes){
 if(!(bytes instanceof Uint8Array))fail("SXP_BYTES_REQUIRED");
 return new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256",bytes));
}
export async function artifactSha256(bytes){
 return Array.from(await digest(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function messageId(phase,value){return artifactSha256(signingBytes(phase,value));}
export async function checkArtifact(bytes,expected){
 if(!hex(expected))fail("SXP_INVALID_ARTIFACT_DIGEST");
 return await artifactSha256(bytes)===expected;
}
/** One deterministic Solana Pay reference per signed offer, not per retry/acceptance.
 * The reference is public and carries no custody or signing capability.
 */
export async function paymentReference(offerId){
 if(!hex(offerId))fail("SXP_INVALID_OFFER_ID");
 return toBase58(await digest(enc.encode(JSON.stringify([VERSION,"payment-reference",NETWORK,offerId]))));
}
async function checked(phase,envelope,key){
 exact(envelope,["message","signature"]);
 const bytes=signingBytes(phase,envelope.message);
 const signature=base58(envelope.signature,64);
 if(!await verifyWalletEd25519(key,bytes,signature))fail("SXP_BAD_SIGNATURE");
 return {value:envelope.message,id:await artifactSha256(bytes)};
}

/** Verify signatures and links against an independently supplied tenant and optional pinned
 * keys. Historical signed timestamps are assertions, not trusted timestamp authority.
 * Repeated verification is intentionally idempotent: it never reserves/credits money,
 * launches a workload, or creates a new agreement in a ledger.
 */
export async function verifyExchange(packet,{tenant,buyer,provider,now=Date.now()}={}){
 if(!id(tenant)||!time(now))fail("SXP_CONTEXT_REQUIRED");
 // Snapshot untrusted data before async cryptography (including browser callers).
 const p=structuredClone(packet);
 exact(p,["offer","acceptance","delivery","decision"]);
 if(!p.offer)fail("SXP_OFFER_REQUIRED");
 const offer=validate("offer",p.offer.message);
 if(offer.tenant!==tenant||buyer!==undefined&&offer.buyer!==buyer||
    provider!==undefined&&offer.provider!==provider)fail("SXP_CONTEXT_MISMATCH");
 if(offer.issuedAt>now)fail("SXP_FUTURE_TIMESTAMP");
 const o=await checked("offer",p.offer,offer.provider);
 const offerId=o.id;
 const reference=offer.priceCents>0?await paymentReference(offerId):null;
 let stage=now>offer.acceptBy?"offer-expired":"offer-open";
 let acceptanceId=null,deliveryId=null,decisionId=null,outputSha256=null,evidenceSha256=null;
 if(p.acceptance!==null){
  const a=await checked("acceptance",p.acceptance,offer.buyer);
  if(a.value.offerId!==offerId||a.value.acceptedAt<offer.issuedAt||
     a.value.acceptedAt>offer.acceptBy||a.value.acceptedAt>now)fail("SXP_ACCEPTANCE_LINK_OR_TIME");
  acceptanceId=a.id;
  stage=now>offer.deliverBy?"delivery-deadline-passed":"agreement-signed";
  if(p.delivery!==null){
   const d=await checked("delivery",p.delivery,offer.provider);
   if(d.value.acceptanceId!==acceptanceId||d.value.deliveredAt<a.value.acceptedAt||
      d.value.deliveredAt>offer.deliverBy||d.value.deliveredAt>now)fail("SXP_DELIVERY_LINK_OR_TIME");
   deliveryId=d.id;outputSha256=d.value.outputSha256;evidenceSha256=d.value.evidenceSha256;
   stage="provider-delivery-attested";
   if(p.decision!==null){
    const r=await checked("decision",p.decision,offer.buyer);
    if(r.value.deliveryId!==deliveryId||r.value.decidedAt<d.value.deliveredAt||
       r.value.decidedAt>now)fail("SXP_DECISION_LINK_OR_TIME");
    decisionId=r.id;stage=r.value.decision==="accepted"?"client-accepted":"client-disputed";
   }
  }else if(p.decision!==null)fail("SXP_MISSING_DELIVERY");
 }else if(p.delivery!==null||p.decision!==null)fail("SXP_MISSING_ACCEPTANCE");
 return {
  schema:VERSION,stage,tenant,offerId,acceptanceId,deliveryId,decisionId,
  principals:{buyer:offer.buyer,provider:offer.provider},
  commitments:{service:offer.service,artifactSha256:offer.artifactSha256,inputSha256:offer.inputSha256,
   outputSha256,evidenceSha256},
  payment:{network:NETWORK,mint:USDC,recipient:offer.recipient,cents:offer.priceCents,reference,
   status:offer.priceCents===0?"not-required":"not-verified"},
  signaturesVerified:true,identityVerified:false,workloadVerified:false,paymentVerified:false,transferTermsMatched:false,
  executionAuthority:false,financialExecution:false
 };
}
