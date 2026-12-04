import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";

const agentId = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const mint = z.string().regex(/^(?:[1-9A-HJ-NP-Za-km-z]{32,44}|[A-Z][A-Z0-9._:-]{1,31})$/);
const solMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const amount = z.number().finite().positive().max(10000);
const venue = z.enum(["jupiter","hyperliquid","ostium"]);
const policyInput = z.object({
 agentId,name:z.string().trim().min(2).max(64),
 mode:z.enum(["observe","propose","paused"]),
 venue,mint,maxOrderUsd:amount.max(1000),maxDailyTurnoverUsd:amount,
 expectedRevision:z.number().int().nonnegative()
}).refine(x=>x.maxOrderUsd<=x.maxDailyTurnoverUsd,"Turnover must cover one order")
 .refine(x=>x.venue!=="jupiter"||solMint.test(x.mint),"Jupiter requires Solana token mint");
const reviewInput = z.object({
 requestId:agentId,agentId,quoteId:agentId,
 side:z.enum(["buy","sell","long","short","close","reduce"]),
 notionalUsd:amount,leverage:z.number().finite().positive().max(100),
 priceImpactBps:z.number().finite().nonnegative().max(10000),
 slippageBps:z.number().finite().nonnegative().max(10000)
});
type Policy = {
 agent_id:string;name:string;mode:string;allowed_venue:string;allowed_mint:string;
 max_order_usd:string;max_daily_turnover_usd:string;live_execution_enabled:boolean;
 revision:number;updated_at:string
};
type Decision = {
 request_id:string;agent_id:string;quote_id:string;decision:string;
 reason_code:string;side:string;venue:string;mint:string;
 notional_usd:string;policy_revision:number;created_at:string
};
async function productionDatabase() {
 const {getSql,dbSource}=await import("@/lib/db");
 if(dbSource!=="neon") throw Error("DURABLE_DATABASE_REQUIRED");
 if(process.env.VITE_AUTH_ENABLED==="false")throw Error("AUTHENTICATION_REQUIRED");
 return getSql();
}
export const listTradingAgents=createServerFn({method:"GET"})
 .middleware([authMiddleware])
 .handler(async({context})=>{
  const sql=await productionDatabase();
  return sql.query<Policy>(
    "select agent_id,name,mode,allowed_venue,allowed_mint,max_order_usd::text,max_daily_turnover_usd::text,live_execution_enabled,revision,updated_at from agent_trade_governance where user_id=$1 order by updated_at desc limit 50",
    [context.userId]);
 });
export const saveTradingAgent=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>policyInput.parse(value))
 .handler(async({data,context})=>{
  const sql=await productionDatabase();
  const args=[context.userId,data.agentId,data.name,data.mode,data.venue,data.mint,
   data.maxOrderUsd,data.maxDailyTurnoverUsd];
  if(data.expectedRevision===0) {
   const created=await sql.query<{revision:number}>(`
     insert into agent_trade_governance
       (user_id,agent_id,name,mode,allowed_venue,allowed_mint,max_order_usd,max_daily_turnover_usd,live_execution_enabled)
     values ($1,$2,$3,$4,$5,$6,$7,$8,false)
     on conflict (user_id,agent_id) do nothing returning revision`,args);
   if(!created.length)throw Error("POLICY_REVISION_CONFLICT");
   return {agentId:data.agentId,revision:created[0].revision,liveExecutionEnabled:false};
  }
  const updated=await sql.query<{revision:number}>(`
   update agent_trade_governance
   set name=$3,mode=$4,allowed_venue=$5,allowed_mint=$6,max_order_usd=$7,
       max_daily_turnover_usd=$8,revision=revision+1,updated_at=now(),
       live_execution_enabled=false
   where user_id=$1 and agent_id=$2 and revision=$9 returning revision`,
   [...args,data.expectedRevision]);
  if(!updated.length)throw Error("POLICY_REVISION_CONFLICT");
  return {agentId:data.agentId,revision:updated[0].revision,liveExecutionEnabled:false};
 });
export const listTradingDecisions=createServerFn({method:"GET"})
 .middleware([authMiddleware])
 .handler(async({context})=>{
  const sql=await productionDatabase();
  return sql.query<Decision>(
   "select request_id,agent_id,quote_id,decision,reason_code,side,venue,mint,notional_usd::text,policy_revision,created_at from agent_trade_decision where user_id=$1 order by created_at desc limit 50",
   [context.userId]);
 });
export const reviewTradingProposal=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>reviewInput.parse(input))
 .handler(async({data,context})=>{
  const sql=await productionDatabase();
  const previous=await sql.query<Decision>(
    "select request_id,agent_id,quote_id,decision,reason_code,side,venue,mint,notional_usd::text,policy_revision,created_at from agent_trade_decision where user_id=$1 and request_id=$2",
    [context.userId,data.requestId]);
  if(previous.length)return {...previous[0],replayed:true,executionAuthorized:false};
  const rows=await sql.query<Policy>(
    "select agent_id,name,mode,allowed_venue,allowed_mint,max_order_usd::text,max_daily_turnover_usd::text,live_execution_enabled,revision,updated_at from agent_trade_governance where user_id=$1 and agent_id=$2",
    [context.userId,data.agentId]);
  if(!rows.length)throw Error("UNKNOWN_AGENT");
  const p=rows[0];
  let decision:"DENY"|"APPROVAL_REQUIRED"|"UPSTREAM_UNAVAILABLE"="DENY";
  let reason="POLICY_DENIED";
  if(p.mode==="paused")reason="AGENT_PAUSED";
  else if(p.mode!=="propose")reason="OBSERVATION_ONLY";
  else if(data.notionalUsd>Number(p.max_order_usd))reason="ORDER_LIMIT";
  else if(!(
     (p.allowed_venue==="jupiter" && ["buy","sell"].includes(data.side)) ||
     (p.allowed_venue!=="jupiter" && ["long","short","close","reduce"].includes(data.side))
   ))reason="UNSUPPORTED_VENUE_SIDE";
  else {
   const url=process.env.PARRALAX_PRETRADE_ORIGIN,token=process.env.PARRALAX_PRETRADE_SERVICE_TOKEN;
   if(!url||!token) {decision="UPSTREAM_UNAVAILABLE";reason="RISK_BACKEND_NOT_CONFIGURED";}
   else {
    try {
     const {createPretradeClient}=await import("../../integrations/parralax-trading/client.mjs");
     const client=createPretradeClient({origin:url,serviceToken:token});
     const result=await client.review({
      principal:context.userId,quoteId:data.quoteId,
      order:{
       requestId:data.requestId,tenantId:context.userId,agentId:data.agentId,
       venue:p.allowed_venue,mint:p.allowed_mint,side:data.side,
       notionalUsd:data.notionalUsd,leverage:data.leverage,
       priceImpactBps:data.priceImpactBps,slippageBps:data.slippageBps
      }
     });
     decision=result.decision==="APPROVAL_REQUIRED"?"APPROVAL_REQUIRED":"DENY";
     reason=result.reason??result.code??result.decision;
    } catch {decision="UPSTREAM_UNAVAILABLE";reason="RISK_EVIDENCE_UNAVAILABLE";}
   }
  }
  // Independent DB row is immutable; failed calls do not acquire execution authority.
  const {createHash}=await import("node:crypto");
  const digest=createHash("sha256").update(JSON.stringify({
   requestId:data.requestId,agentId:data.agentId,quoteId:data.quoteId,
   policyRevision:p.revision,mode:p.mode,venue:p.allowed_venue,mint:p.allowed_mint,
   decision,reason,side:data.side,notionalUsd:data.notionalUsd
  })).digest("hex");
  await sql.query(`insert into agent_trade_decision
   (user_id,request_id,agent_id,quote_id,side,venue,mint,notional_usd,decision,reason_code,policy_revision,evidence_sha256)
   values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
   on conflict (user_id,request_id) do nothing`,
   [context.userId,data.requestId,data.agentId,data.quoteId,data.side,p.allowed_venue,
    p.allowed_mint,data.notionalUsd,decision,reason.slice(0,100),p.revision,digest]);
  const stored=await sql.query<Decision>(
   "select request_id,agent_id,quote_id,decision,reason_code,side,venue,mint,notional_usd::text,policy_revision,created_at from agent_trade_decision where user_id=$1 and request_id=$2",
   [context.userId,data.requestId]);
  if(!stored.length)throw Error("DECISION_PERSISTENCE_FAILED");
  return {...stored[0],executionAuthorized:false,requiresWalletSignature:true,
   note:"Only a risk decision was recorded; no trade or payment was submitted."};
 });

export const pauseAllTradingAgents=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .handler(async({context})=>{
  const sql=await productionDatabase();
  const rows=await sql.query<{agent_id:string}>(`
   update agent_trade_governance
    set mode='paused',live_execution_enabled=false,
        revision=revision+1,updated_at=now()
   where user_id=$1 and mode<>'paused'
   returning agent_id`,[context.userId]);
  return {paused:rows.length,executionAuthorized:false,
   note:"New agent proposals are paused. Existing exchange orders or open positions are not automatically closed."};
 });
