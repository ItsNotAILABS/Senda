/**
 * Senda shared read-only service core: never signs, executes, funds or pays out.
 * All adapters receive validated, bounded inputs; no caller-selectable origins.
 */
import {fetchCyberQuote,validateCyberRequest} from "../../src/lib/cyber-dex.mjs";
import {readCommercialUsage} from "./commercial.mjs";
import {calculate} from "./finance-contract.mjs";
import {financeService} from "./finance-provider.mjs";
import {walletBalance,paymentVerify,validateWallet,validatePayment,riskExposure,releaseCatalog,pathCatalog,treasuryAllocation,verifyArtifact,perpDepth} from "./fintech.mjs";
import {merchant,MerchantError} from './merchant.mjs';
import {merchantHistory,HistoryError} from './merchant-history.mjs';
import {createHash} from "node:crypto";
import {catalog,markets,rails,ACTIONS} from "./registry.mjs";
import {buildUsdcPayLink} from "../../src/lib/solana-pay-request.mjs";
import {verifySolanaPayReference} from "./solana-pay-proof.mjs";
import {createSendaEventClient} from "../event-intelligence/sdk/client.mjs";
import {createFinanceClient} from "../../integrations/parralax-finance/client.mjs";

const ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SOL=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TOKEN=/^[A-Za-z0-9_-]{32,256}$/;
const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const own=(v,k)=>Object.prototype.hasOwnProperty.call(v,k);
export class SendaGatewayError extends Error{
 constructor(status,code){super(code);this.status=status;this.code=code;}
}
function object(value){return value&&typeof value==="object"&&!Array.isArray(value)?value:{};}
function exactKeys(value,keys){
 const x=object(value);
 if(Object.keys(x).some(k=>!keys.includes(k)))throw new SendaGatewayError(400,"UNSUPPORTED_INPUT");
 return x;
}
function address(v){
 if(typeof v!=="string"||!SOL.test(v))throw new SendaGatewayError(400,"INVALID_SOLANA_MINT");
 return v;
}
function origin(value,{allowLoopback=true}={}){
 if(typeof value!=="string"||!value)throw new SendaGatewayError(503,"SERVICE_NOT_CONFIGURED");
 let url;try{url=new URL(value);}catch{throw new SendaGatewayError(503,"SERVICE_ORIGIN_INVALID");}
 const local=allowLoopback&&url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname);
 if((url.protocol!=="https:"&&!local)||url.username||url.password||url.search||url.hash||url.pathname!=="/")
  throw new SendaGatewayError(503,"SERVICE_ORIGIN_INVALID");
 return url;
}
async function jsonRequest(fetchImpl,url,options,timeoutMs=8000){
 let response;
 try{
  response=await fetchImpl(url,{...options,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(timeoutMs)});
 }catch{throw new SendaGatewayError(503,"UPSTREAM_UNAVAILABLE");}
 if(!response.ok)throw new SendaGatewayError(503,"UPSTREAM_UNAVAILABLE");
 let parsed;try{parsed=await response.json();}catch{throw new SendaGatewayError(502,"UPSTREAM_RESPONSE_INVALID");}
 if(!parsed||typeof parsed!=="object")throw new SendaGatewayError(502,"UPSTREAM_RESPONSE_INVALID");
 return parsed;
}
export function hashServiceKey(token){
 if(typeof token!=="string"||!TOKEN.test(token))throw new SendaGatewayError(401,"INVALID_SERVICE_KEY");
 return createHash("sha256").update(token).digest("hex");
}
/**
 * SQL queries must use a durable PostgreSQL backend. No PGLite fallback.
 * Auth+quota are database-atomic across Senda instances and tenant-bound.
 */
export async function authorizeService({query,token,scope,limit=60}){
 if(typeof query!=="function")throw new SendaGatewayError(503,"AUTH_STORE_UNAVAILABLE");
 const hash=hashServiceKey(token);
 if(!Number.isSafeInteger(limit)||limit<1||limit>60)
  throw new SendaGatewayError(503,"AUTH_STORE_UNAVAILABLE");
 const admitted=await query(
  "SELECT tenant_id,result_code FROM public.senda_gateway_admit($1,$2,$3)",
  [hash,scope,limit]);
 if(admitted.length!==1)throw new SendaGatewayError(503,"AUTH_STORE_UNAVAILABLE");
 const row=admitted[0];
 if(row.result_code==="UNAUTHORIZED")throw new SendaGatewayError(401,"UNAUTHORIZED");
 if(row.result_code==="SCOPE_DENIED")throw new SendaGatewayError(403,"SCOPE_DENIED");
 if(row.result_code==="PLAN_SUSPENDED")throw new SendaGatewayError(403,"PLAN_SUSPENDED");
 if(row.result_code==="MONTHLY_QUOTA_EXCEEDED")throw new SendaGatewayError(429,"MONTHLY_QUOTA_EXCEEDED");
 if(row.result_code==="RATE_LIMITED")throw new SendaGatewayError(429,"RATE_LIMITED");
 if(row.result_code!=="OK"||typeof row.tenant_id!=="string")
  throw new SendaGatewayError(503,"AUTH_STORE_UNAVAILABLE");
 return Object.freeze({tenantId:row.tenant_id,keyHash:hash,scope});
}
export async function dispatchService(action,args,{env={},fetchImpl=globalThis.fetch,query,principal}={}){
 const x=object(args);
 if(action==="payments.events.list"||action==="payments.invoice.list"){
  try{return await merchantHistory(action,args,{env,query,principal});}
  catch(e){if(e instanceof HistoryError)throw new SendaGatewayError(e.status,e.code);throw e;}
 }
 if(["payments.invoice.create","payments.invoice.get","payments.invoice.reconcile"].includes(action)){
  try{return await merchant(action,args,{env,query,principal,request:fetchImpl});}
  catch(e){if(e instanceof MerchantError)throw new SendaGatewayError(e.status,e.code);throw e;}
 }
 if(action==="compute.verify"||action==="markets.perps"){
  const q=exactKeys(x,action==="compute.verify"?["service","sha256"]:["coin"]);
  try{return await (action==="compute.verify"?verifyArtifact:perpDepth)(q,{env,request:fetchImpl});}
  catch{throw new SendaGatewayError(503,"PROVIDER_EVIDENCE_UNAVAILABLE");}
 }
 if(action==="wallet.balance"||action==="payments.usdc.verify"){
  try{action==="wallet.balance"?validateWallet(args):validatePayment(args);}catch{throw new SendaGatewayError(400,"INVALID_FINTECH_INPUT");}
  try{return await (action==="wallet.balance"?walletBalance:paymentVerify)(args,{env,request:fetchImpl});}
  catch{throw new SendaGatewayError(503,"CHAIN_EVIDENCE_UNAVAILABLE");}
 }
 if(action==="risk.exposure"||action==="treasury.allocate"){
  try{return (action==="risk.exposure"?riskExposure:treasuryAllocation)(args);}catch{throw new SendaGatewayError(400,"INVALID_FINTECH_INPUT");}
 }
 if(action==="compute.releases"||action==="markets.paths"){
  exactKeys(x,[]);
  try{return await (action==="compute.releases"?releaseCatalog:pathCatalog)({env,request:fetchImpl});}
  catch{throw new SendaGatewayError(503,"REGISTRY_UNAVAILABLE");}
 }
 if(action==="global.corridors"){
  const q=exactKeys(x,["marketId"]);if(typeof q.marketId!=="string"||!markets().some(m=>m.id===q.marketId))throw new SendaGatewayError(400,"UNKNOWN_MARKET");
  return {market:markets().find(m=>m.id===q.marketId),rails:rails(q),payoutEnabled:false,kind:"research-only",book:"Cash-out is the house book. This action does not quote it and does not send."};
 }
 if(action==="finance.calculate"){
  const q=exactKeys(x,["calculation","input"]);
  try{calculate(q.calculation,q.input);}catch{throw new SendaGatewayError(400,"INVALID_FINANCE_INPUT");}
  try{return await financeService(q.calculation,q.input,{env,request:fetchImpl});}
  catch{throw new SendaGatewayError(503,"FINANCE_UNAVAILABLE");}
 }
 if(action==="usage.current"){
  exactKeys(x,[]);
  if(principal?.scope!=="usage:read")throw new SendaGatewayError(403,"SCOPE_DENIED");
  let usage;try{usage=await readCommercialUsage(query,principal.keyHash);}catch{throw new SendaGatewayError(503,"USAGE_UNAVAILABLE");}
  if(!usage)throw new SendaGatewayError(404,"COMMERCIAL_USAGE_NOT_FOUND");
  return usage;
 }
 if(action==="markets.quote"){
  const q=exactKeys(x,["network","quote"]);
  if(!q.quote||typeof q.quote!=="object"||Array.isArray(q.quote))throw new SendaGatewayError(400,"INVALID_QUOTE_REQUEST");
  const target=q.network==="solana-mainnet"?"liquify.compare":q.network==="ethereum-mainnet"?"cyber.compare":null;
  if(!target)throw new SendaGatewayError(400,"UNSUPPORTED_NETWORK");
  const result=await dispatchService(target,q.quote,{env,fetchImpl});
  return {network:q.network,quote:result,executionEnabled:false};
 }
 if(action==="catalog.list"){
  exactKeys(x,[]);return catalog(env);
 }
 if(action==="liquify.markets"){
  const q=exactKeys(x,["query","region"]);
  if(q.query!==undefined&&(typeof q.query!=="string"||q.query.length>80))throw new SendaGatewayError(400,"INVALID_QUERY");
  if(q.region!==undefined&&(typeof q.region!=="string"||q.region.length>50))throw new SendaGatewayError(400,"INVALID_REGION");
  return {kind:"research",markets:markets(q),execution:"disabled"};
 }
 if(action==="liquify.rails"){
  const q=exactKeys(x,["marketId"]);
  if(typeof q.marketId!=="string"||q.marketId.length>30)throw new SendaGatewayError(400,"INVALID_REGION");
  return {kind:"research",rails:rails(q),execution:"disabled"};
 }
 if(action==="cyber.compare"){
  const q=exactKeys(x,["input","output","amount","slippageBps","gasPriceWei"]);
  let input;try{input=validateCyberRequest(q);}catch{throw new SendaGatewayError(400,"INVALID_CYBER_QUOTE_REQUEST");}
  try{return await fetchCyberQuote(input,{env,request:fetchImpl});}
  catch{throw new SendaGatewayError(503,"CYBER_QUOTE_UNAVAILABLE");}
 }
 if(action==="liquify.compare"){
  const q=exactKeys(x,["inputMint","outputMint","amountRaw"]);
  const inputMint=address(q.inputMint),outputMint=address(q.outputMint);
  if(inputMint===outputMint)throw new SendaGatewayError(400,"IDENTICAL_MINTS");
  if(typeof q.amountRaw!=="string"||!/^[1-9][0-9]{0,12}$/.test(q.amountRaw)||BigInt(q.amountRaw)>1000000000000n)
   throw new SendaGatewayError(400,"INVALID_RAW_AMOUNT");
  const base=origin(env.SENDA_LIQUIFY_ORIGIN);
  const secret=env.SENDA_ROUTER_INTERNAL_KEY;
  if(typeof secret!=="string"||secret.length<32)throw new SendaGatewayError(503,"SERVICE_NOT_CONFIGURED");
  const url=new URL("/v2/compare",base);
  url.search=new URLSearchParams({inputMint,outputMint,amount:q.amountRaw}).toString();
  const data=await jsonRequest(fetchImpl,url.toString(),{
   method:"GET",headers:{"x-senda-router-key":secret,accept:"application/json"}
  });
  if(!Array.isArray(data.routes))throw new SendaGatewayError(502,"UPSTREAM_RESPONSE_INVALID");
  return {source:"liquify",observed:data,execution:"disabled",signed:false};
 }
 if(action==="events.markets"||action==="events.market"){
  if(!env.SENDA_EVENT_SERVICE_ORIGIN||!env.SENDA_EVENT_SERVICE_KEY)
   throw new SendaGatewayError(503,"SERVICE_NOT_CONFIGURED");
  origin(env.SENDA_EVENT_SERVICE_ORIGIN);
  const client=createSendaEventClient({
    baseUrl:env.SENDA_EVENT_SERVICE_ORIGIN,apiKey:env.SENDA_EVENT_SERVICE_KEY,fetchImpl
  });
  if(action==="events.market"){
   const q=exactKeys(x,["ticker"]);
   if(typeof q.ticker!=="string"||!/^[A-Z0-9][A-Z0-9._-]{2,119}$/.test(q.ticker))
    throw new SendaGatewayError(400,"INVALID_TICKER");
   return client.market(q.ticker);
  }
  const q=exactKeys(x,["query","limit"]);
  if(q.query!==undefined&&(typeof q.query!=="string"||q.query.length>80))
   throw new SendaGatewayError(400,"INVALID_QUERY");
  if(q.limit!==undefined&&(!Number.isInteger(q.limit)||q.limit<1||q.limit>50))
   throw new SendaGatewayError(400,"INVALID_LIMIT");
  return client.listMarkets({q:q.query??"",limit:q.limit??20});
 }
 if(action==="parralax.research"){
  const q=exactKeys(x,["requestId","instrument","horizon"]);
  if(typeof q.requestId!=="string"||!ID.test(q.requestId)||
     typeof q.instrument!=="string"||!/^[A-Za-z0-9._:-]{2,32}$/.test(q.instrument)||
     !["1h","1d","7d","30d"].includes(q.horizon))
   throw new SendaGatewayError(400,"INVALID_RESEARCH_REQUEST");
  if(!env.PARRALAX_FINANCE_ORIGIN||!env.PARRALAX_FINANCE_SERVICE_TOKEN)
   throw new SendaGatewayError(503,"SERVICE_NOT_CONFIGURED");
  origin(env.PARRALAX_FINANCE_ORIGIN);
  const client=createFinanceClient({
   origin:env.PARRALAX_FINANCE_ORIGIN,token:env.PARRALAX_FINANCE_SERVICE_TOKEN,fetchImpl
  });
  return client.research(q.requestId,{instrument:q.instrument,horizon:q.horizon});
 }
 if(action==="payments.usdc.request"){
  const q=exactKeys(x,["to","cents","reference","memo"]);
  const to=address(q.to);
  if(!Number.isSafeInteger(q.cents)||q.cents<1||q.cents>1000000)
   throw new SendaGatewayError(400,"INVALID_PAYMENT_AMOUNT");
  if(q.reference!==undefined)address(q.reference);
  if(q.memo!==undefined&&(typeof q.memo!=="string"||q.memo.length>80))
   throw new SendaGatewayError(400,"INVALID_MEMO");
  return {kind:"unsigned-payment-request",asset:"USDC",network:"solana-mainnet",
   cents:q.cents,recipient:to,
   uri:buildUsdcPayLink({to,cents:q.cents,mint:USDC,memo:q.memo??"",reference:q.reference}),
   signed:false,submitted:false,settled:false};
 }
 if(action==="payments.usdc.proof"){
  const q=exactKeys(x,["signature","recipient","reference","cents"]);
  try{validatePayment(q);}catch{throw new SendaGatewayError(400,"INVALID_PAYMENT_PROOF");}
  if(env.SENDA_PAYMENT_PROOF_ENABLED!=="true"||!env.SENDA_FINTECH_SOLANA_RPC)
   throw new SendaGatewayError(503,"PAYMENT_PROOF_NOT_CONFIGURED");
  // The caller cannot select RPC hosts, adjust immutable invoice terms, or credit money.
  return verifySolanaPayReference(q,{endpoint:env.SENDA_FINTECH_SOLANA_RPC,fetchImpl});
 }
 if(action==="agents.capabilities"){
  exactKeys(x,[]);
  return {kind:"capabilities",execution:"user-wallet-only",autonomousSigning:false,
   capabilities:["research","quotes","payment-request","human-approved-trade-plan"],
   desks:{world:"Places and the cNGN token. Not a cash-out.",house:"The book. Rosis posts the south. The house posts US ACH. The Nigeria book posts naira after the person signs USDC."},
   rails:"method rails on /api/agent reads that book. signs is false. It does not send.",
   note:"Agent service credentials cannot authorize trading, custody or spending."};
 }
 throw new SendaGatewayError(404,"ACTION_NOT_FOUND");
}
export function scopeFor(action){
 return own(ACTIONS,action)?ACTIONS[action].scope:null;
}
