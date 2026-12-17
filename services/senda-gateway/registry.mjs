/**
 * Truthful, non-signing product catalog. A configured provider is not a live
 * provider; status labels never grant financial execution authority.
 */
import {LIQUIFY_MARKETS,LIQUIFY_RAILS} from "../../src/lib/liquify-global.mjs";
export const ACTIONS=Object.freeze({
  "protocol.exchange.verify":{scope:"agents:read",mode:"signed-evidence-verification",product:"compute"},
  "protocol.exchange.request":{scope:"payments:prepare",mode:"unsigned-agreement-payment",product:"pay"},
  "protocol.exchange.payment":{scope:"payments:verify",mode:"chain-evidence",product:"pay"},
  "payments.invoice.create":{scope:"invoices:write",mode:"unsigned-invoice",product:"pay"},
  "payments.invoice.get":{scope:"invoices:read",mode:"merchant-read",product:"pay"},
  "payments.invoice.reconcile":{scope:"invoices:reconcile",mode:"accounting-only",product:"pay"},
  "compute.verify":{scope:"compute:read",mode:"artifact-verification",product:"compute"},
  "markets.perps":{scope:"perps:read",mode:"reference-depth",product:"trade"},
  "wallet.balance":{"scope":"wallet:read","mode":"chain-read","product":"wallet"},
  "payments.usdc.verify":{"scope":"payments:verify","mode":"chain-evidence","product":"pay"},
  "global.corridors":{"scope":"global:read","mode":"research-only","product":"global"},
  "markets.paths":{"scope":"paths:read","mode":"devnet-read","product":"trade"},
  "treasury.allocate":{"scope":"treasury:calculate","mode":"calculation-only","product":"treasury"},
  "compute.releases":{"scope":"compute:read","mode":"manifest-read","product":"compute"},
  "risk.exposure":{"scope":"risk:calculate","mode":"calculation-only","product":"risk"},
  "finance.calculate":{scope:"finance:calculate",mode:"calculation-only",product:"developer"},
  "usage.current":{scope:"usage:read",mode:"read-only",product:"developer"},
  "markets.quote":{scope:"markets:quote",mode:"quote-only",product:"liquify"},
  "catalog.list":{scope:"catalog:read",mode:"read-only",product:"ecosystem"},
  "liquify.markets":{scope:"liquify:read",mode:"research-only",product:"liquify"},
  "liquify.rails":{scope:"liquify:read",mode:"research-only",product:"liquify"},
  "cyber.compare":{scope:"cyber:quote",mode:"quote-only",product:"liquify"},
  "liquify.compare":{scope:"liquify:quote",mode:"quote-only",product:"liquify"},
  "events.markets":{scope:"events:read",mode:"research-only",product:"trade"},
  "events.market":{scope:"events:read",mode:"research-only",product:"trade"},
  "parralax.research":{scope:"risk:read",mode:"analysis-only",product:"agents"},
  "payments.usdc.request":{scope:"payments:prepare",mode:"unsigned-request",product:"pay"},
  "agents.capabilities":{scope:"agents:read",mode:"plan-only",product:"agents"}
});
const configured=(env,keys)=>keys.every(k=>typeof env[k]==="string"&&env[k].trim().length>0);
export function catalog(env={}){
 const services=[
  {id:"wallet",product:"pay",state:"wallet-signature-required",execution:"user-wallet-only"},
  {id:"liquify",product:"liquify",state:configured(env,["SENDA_LIQUIFY_ORIGIN","SENDA_ROUTER_INTERNAL_KEY"])?"configured-unverified":"not-configured",execution:"disabled"},
  {id:"services-on-solana",product:"developer",state:env.SENDA_FINANCE_ENABLED==="true"&&configured(env,["SENDA_FINANCE_ORIGIN"])?"configured-unverified":"not-configured",execution:"disabled"},
  {id:"cyber",product:"liquify",state:env.SENDA_CYBER_ENABLED==="true"&&configured(env,["SENDA_CYBER_ORIGIN","SENDA_CYBER_KEY"])?"configured-unverified":"not-configured",execution:"disabled"},
  {id:"events",product:"trade",state:configured(env,["SENDA_EVENT_SERVICE_ORIGIN","SENDA_EVENT_SERVICE_KEY"])?"configured-unverified":"not-configured",execution:"disabled"},
  {id:"parralax",product:"agents",state:configured(env,["PARRALAX_FINANCE_ORIGIN","PARRALAX_FINANCE_SERVICE_TOKEN"])?"configured-unverified":"not-configured",execution:"disabled"},
  {id:"bitso",product:"liquify",state:"candidate",execution:"disabled"},
  {id:"bridge",product:"pay",state:"pilot-gated",execution:"disabled"},
  {id:"cards",product:"pay",state:"not-connected",execution:"disabled"},
  {id:"treasury",product:"agents",state:"not-deployed",execution:"disabled"}
 ];
 return {schema:"senda.services.catalog.v1",
  products:[{id:"trade",path:"/invest"},{id:"pay",path:"/payments"},{id:"agents",path:"/agents"},{id:"liquify",path:"/liquify"}],
  actions:Object.entries(ACTIONS).map(([name,contract])=>({name,...contract})),
  families:["liquidity","wallet","payments","global-money","markets","treasury","compute","risk"],
  services,regions:LIQUIFY_MARKETS.length,rails:LIQUIFY_RAILS.length,
  fiatPayout:"disabled",agentSigning:"disabled",
  note:"Provider configuration and source code are not proof of production access, settlement, or eligibility."};
}
export function markets({query="",region="all"}={}){
 const q=String(query).trim().toLowerCase();
 if(q.length>80)throw new Error("SEARCH_TOO_LONG");
 return LIQUIFY_MARKETS.filter(m=>(region==="all"||m.id===region||m.region===region)&&(!q||[m.name,m.currency,m.focus,...m.assets].some(v=>v.toLowerCase().includes(q))));
}
export function rails({marketId}={}){
 const market=LIQUIFY_MARKETS.find(m=>m.id===marketId);
 if(!market)throw new Error("UNKNOWN_MARKET");
 return market.rails.map(id=>LIQUIFY_RAILS.find(r=>r.id===id)).filter(Boolean);
}
