/**
 * Senda Money: explicit, evidence-driven corridor selection.
 * "published" is provider documentation, NOT an entitlement to execute.
 * This service never assumes that a USDC chain transfer equals a bank payout.
 */
export const CORRIDORS=Object.freeze([
 {id:"us-mx-spei",from:"US",to:"MX",input:"USD",output:"MXN",rail:"spei-clabe",
  provider:"bitso-business",class:"bank-payout",availability:"provider-contract-required",
  requires:["partner-entitlement","sender-screening","beneficiary-screening","fx-executable-quote",
    "quote-expiry","fee-disclosure","receiver-clabe","recipient-consent","settlement-reconciliation"]},
 {id:"us-mx-card",from:"US",to:"MX",input:"USD",output:"MXN",rail:"spei-debitcard",
  provider:"bitso-business",class:"card-account-payout",availability:"provider-contract-required",
  requires:["partner-entitlement","sender-screening","beneficiary-screening","debitcard-taxonomy",
    "fx-executable-quote","fee-disclosure","recipient-consent","settlement-reconciliation"]},
 {id:"us-mx-phone",from:"US",to:"MX",input:"USD",output:"MXN",rail:"spei-phonenum",
  provider:"bitso-business",class:"phone-registered-bank-payout",availability:"provider-contract-required",
  requires:["partner-entitlement","sender-screening","beneficiary-screening","bank-registered-phone",
    "fx-executable-quote","fee-disclosure","recipient-consent","settlement-reconciliation"]},
 {id:"us-br-pix",from:"US",to:"BR",input:"USD",output:"BRL",rail:"pix",
  provider:"licensed-regional-partner",class:"instant-bank-payout",availability:"partner-pending",
  requires:["licensed-local-partner","pix-key-verification","sanctions","fx-quote","consent","receipt"]},
 {id:"us-co-bre-b",from:"US",to:"CO",input:"USD",output:"COP",rail:"bre-b",
  provider:"licensed-regional-partner",class:"instant-bank-payout",availability:"partner-pending",
  requires:["licensed-local-partner","recipient-key-verification","sanctions","fx-quote","consent","receipt"]},
 {id:"us-co-ach",from:"US",to:"CO",input:"USD",output:"COP",rail:"ach-colombia",
  provider:"licensed-regional-partner",class:"bank-payout",availability:"partner-pending",
  requires:["licensed-local-partner","bank-details","sanctions","fx-quote","consent","receipt"]},
 {id:"us-ar-ars",from:"US",to:"AR",input:"USD",output:"ARS",rail:"bank-transfer",
  provider:"licensed-regional-partner",class:"bank-payout",availability:"partner-pending",
  requires:["licensed-local-partner","beneficiary-verification","fx-quote","consent","receipt"]},
 {id:"us-us-fednow",from:"US",to:"US",input:"USD",output:"USD",rail:"fednow",
  provider:"participating-financial-institution",class:"bank-transfer",availability:"partner-pending",
  requires:["licensed-bank","recipient-validation","return-process","funding","consent","receipt"]},
 {id:"us-us-ach",from:"US",to:"US",input:"USD",output:"USD",rail:"ach",
  provider:"licensed-bank-partner",class:"bank-transfer",availability:"partner-pending",
  requires:["licensed-bank","recipient-validation","returns","funding","consent","receipt"]},
 {id:"wallet-usdc",from:"GLOBAL",to:"GLOBAL",input:"USDC",output:"USDC",rail:"solana-usdc",
  provider:"wallet-native",class:"wallet-transfer",availability:"existing-wallet-path",
  requires:["exact-token-mint","user-wallet-signature","chain-confirmation","chain-reconciliation"]}
]);
export function listCorridors({from,to}={}){
 return CORRIDORS.filter(r=>(!from||r.from===from)&&(!to||r.to===to)).map(r=>({...r,
  payoutConnected:false,providerQuoteAvailable:false,
  note:r.availability==="existing-wallet-path"?"Use existing verified wallet transfer. Not a fiat bank payout.":
   "Rail published or researched; no Senda payout entitlement or production funding verified."}));
}
const ID=/^[A-Za-z0-9._:-]{8,128}$/;
const CURRENCY=/^[A-Z]{3,5}$/;
const minor=/^[1-9][0-9]{0,17}$/;
const positive=x=>typeof x==="string"&&minor.test(x);
const keys=["principalMinor","providerFeeMinor","otherFeeMinor","recipientMinor"];
/**
 * Only a trusted verified provider quote can populate recipient and fee amounts.
 * This is a readiness review, never a funding debit or a payment claim.
 */
export function inspectTransferQuote({corridorId,transferId,quote,entitlement,customer}={},now=Date.now()){
 const blocked=[];
 const lane=CORRIDORS.find(r=>r.id===corridorId);
 if(!lane)return {status:"BLOCKED",reasons:["CORRIDOR_UNKNOWN"],canSubmit:false};
 if(!ID.test(transferId||""))blocked.push("TRANSFER_ID_INVALID");
 if(lane.availability==="existing-wallet-path")blocked.push("USE_WALLET_SIGNED_PATH");
 if(entitlement?.providerId!==lane.provider||entitlement?.verifiedByLicensedPartner!==true||
    entitlement?.corridors?.includes?.(lane.id)!==true||
    entitlement?.kycKybAccepted!==true||entitlement?.amlProgramApproved!==true)
  blocked.push("PROVIDER_ENTITLEMENT_MISSING");
 if(customer?.senderScreened!==true||customer?.beneficiaryScreened!==true||
   customer?.userConsentVerified!==true)blocked.push("SCREENING_OR_CONSENT_MISSING");
 if(!quote||quote.corridorId!==lane.id||quote.transferId!==transferId||
  quote.currency!==lane.output||quote.sourceCurrency!==lane.input||
  !ID.test(quote.quoteId||"")||!ID.test(quote.providerReference||"")||
  quote.verifiedByProviderAdapter!==true||quote.executable!==true||
  !Number.isSafeInteger(quote.expiresAtMs)||quote.expiresAtMs<=now||
  quote.expiresAtMs>now+3600000||
  !positive(quote.sourceMinor)||!positive(quote.recipientMinor)||
  !keys.slice(1,3).every(k=>typeof quote[k]==="string"&&/^[0-9]{1,18}$/.test(quote[k])))
  blocked.push("VERIFIED_EXECUTABLE_QUOTE_REQUIRED");
 if(!quote||quote.disclosureAcceptedByCustomer!==true||
  quote.feesDisclosed!==true||quote.rateDisclosed!==true||
  quote.deliveryEstimateDisclosed!==true||quote.refundRulesDisclosed!==true)
  blocked.push("DISCLOSURES_MISSING");
 // Currency-specific minor units are kept as strings; never use float money math.
 return {schema:"senda.money.corridor-preflight.v1",corridorId:lane.id,
  status:blocked.length?"BLOCKED":"REVIEW_REQUIRED",
  reasons:blocked,canSubmit:false,requiresIndependentApproval:true,
  requiresAtomicIdempotency:true,
  note:"Preflight is not authorization to send funds. A licensed provider and separately approved debit are required."};
}
