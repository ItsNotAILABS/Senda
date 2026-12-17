import {verifyExchange} from "../../src/lib/protocols/service-exchange.mjs";
import {paymentVerify,validatePayment} from "./fintech.mjs";
import {buildUsdcPayLink} from "../../src/lib/solana-pay-request.mjs";

export class ExchangeError extends Error{
 constructor(status,code){super(code);this.status=status;this.code=code;}
}
export async function exchangeService(action,args,{principal,env,request=fetch,now=Date.now}={}){
 const payment=action==="protocol.exchange.payment";
 const prepare=action==="protocol.exchange.request";
 const scope=payment?"payments:verify":prepare?"payments:prepare":"agents:read";
 const keys=payment?["packet","signature"]:["packet"];
 if(!args||typeof args!=="object"||Array.isArray(args)||Object.keys(args).length!==keys.length||
    !keys.every(k=>Object.hasOwn(args,k)))throw new ExchangeError(400,"SXP_INVALID_FIELDS");
 if(!principal?.tenantId||principal.scope!==scope)
  throw new ExchangeError(403,"SCOPE_DENIED");
 let receipt;
 try{receipt=await verifyExchange(args.packet,{tenant:principal.tenantId,now:now()});}
 catch(e){
  if(e?.code==="SXP_CONTEXT_MISMATCH")throw new ExchangeError(403,e.code);
  throw new ExchangeError(400,typeof e?.code==="string"&&/^SXP_[A-Z_]+$/.test(e.code)?e.code:"SXP_INVALID_PACKET");
 }
 if(prepare){
  // Pay-on-acceptance profile. The client decision is never a transaction signature.
  if(receipt.stage!=="client-accepted"||receipt.payment.cents===0)
   throw new ExchangeError(409,"SXP_PAYMENT_REQUEST_NOT_APPLICABLE");
  const {recipient,cents,mint,reference}=receipt.payment;
  return {...receipt,payment:{...receipt.payment,status:"unsigned-request",
   uri:buildUsdcPayLink({to:recipient,cents,mint,reference})},signed:false,submitted:false};
 }
 if(!payment)return receipt;
 if(!receipt.acceptanceId||receipt.payment.cents===0)throw new ExchangeError(409,"SXP_PAYMENT_NOT_APPLICABLE");
 // The offer fixes recipient, amount and reference. The caller cannot substitute them.
 const terms={signature:args.signature,recipient:receipt.payment.recipient,
  reference:receipt.payment.reference,cents:receipt.payment.cents};
 try{validatePayment(terms);}catch{throw new ExchangeError(400,"SXP_INVALID_PAYMENT_SIGNATURE");}
 let observation;
 try{observation=await paymentVerify(terms,{env,request});}
 catch{throw new ExchangeError(503,"CHAIN_EVIDENCE_UNAVAILABLE");}
 return {...receipt,payment:{...receipt.payment,status:observation.status,observation},
  transferTermsMatched:observation.status==="finalized-transfer-matched",
  payerVerified:false,paymentTimeVerified:false,invoiceCredited:false};
}
