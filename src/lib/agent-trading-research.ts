import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {authMiddleware} from "@/lib/auth/middleware";
const id=z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const input=z.object({
 agentId:id,quoteId:id,requestId:id,
 notionalUsd:z.number().finite().positive().max(1000)
});
type Stored={request_id:string;agent_id:string;quote_id:string;status:string;response:unknown;created_at:string};
export const listAgentResearchReceipts=createServerFn({method:"GET"})
 .middleware([authMiddleware])
 .handler(async({context})=>{
  const {getSql,dbSource}=await import("@/lib/db");
  if(dbSource!=="neon"||process.env.VITE_AUTH_ENABLED==="false")
   throw Error("DURABLE_AUTHENTICATED_DATABASE_REQUIRED");
  const sql=await getSql();
  return sql.query<Stored>(
   "select request_id,agent_id,quote_id,status,response,created_at from agent_trade_research_receipt where user_id=$1 order by created_at desc limit 30",
   [context.userId]);
 });
export const runAgentMarketResearch=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>input.parse(value))
 .handler(async({data,context})=>{
  const {getSql,dbSource}=await import("@/lib/db");
  if(dbSource!=="neon"||process.env.VITE_AUTH_ENABLED==="false")
   throw Error("DURABLE_AUTHENTICATED_DATABASE_REQUIRED");
  const sql=await getSql();
  const old=await sql.query<Stored>(
   "select request_id,agent_id,quote_id,status,response,created_at from agent_trade_research_receipt where user_id=$1 and request_id=$2",
   [context.userId,data.requestId]);
  if(old.length)return {...old[0],replayed:true};
  const policies=await sql.query<{mode:string;allowed_venue:string;allowed_mint:string;max_order_usd:string}>(
   "select mode,allowed_venue,allowed_mint,max_order_usd::text from agent_trade_governance where user_id=$1 and agent_id=$2",
   [context.userId,data.agentId]);
  const p=policies[0];
  if(!p||p.mode==="paused")throw Error("AGENT_NOT_AVAILABLE");
  if(p.allowed_venue!=="jupiter")throw Error("VENUE_RESEARCH_ADAPTER_NOT_CONNECTED");
  if(data.notionalUsd>Number(p.max_order_usd))throw Error("RESEARCH_REQUEST_OVER_CAP");
  // Jupiter quote input is USDC minor units, not token units.
  const amountRaw=Math.round(data.notionalUsd*1e6).toString();
  let status:"REVIEW"|"HOLD"|"DENY"|"UNAVAILABLE"="UNAVAILABLE";
  let report:unknown={schema:"senda.research.unavailable.v1",reason:"RESEARCH_SERVICE_NOT_CONFIGURED",executionEnabled:false};
  const origin=process.env.PARRALAX_RESEARCH_ORIGIN;
  const token=process.env.PARRALAX_RESEARCH_SERVICE_TOKEN;
  if(origin&&token&&token.length>=32){
   try{
    const root=new URL(origin);
    if(root.protocol!=="https:"&&!(root.protocol==="http:"&&["127.0.0.1","localhost"].includes(root.hostname)))
     throw Error("PRIVATE_HTTPS_REQUIRED");
    if(root.username||root.password||root.search||root.hash)throw Error("UNSAFE_ORIGIN");
    const response=await fetch(new URL("/v1/agents/research",root),{
     method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token,
      "x-service-principal":context.userId},
     body:JSON.stringify({
      schema:"senda.research.request.v1",requestId:data.requestId,
      tenantId:context.userId,agentId:data.agentId,
      quoteId:data.quoteId,symbol:"SOLANA_ASSET",instrumentMint:p.allowed_mint,inputAmountRaw:amountRaw
     }),
     signal:AbortSignal.timeout(9000),redirect:"error"
    });
    if(!response.ok)throw Error("RESEARCH_SERVICE_UNAVAILABLE");
    const result=await response.json();
    if(result?.schema!=="parralax.research-swarm.v1"||
      result.requestId!==data.requestId||result.tenantId!==context.userId||
      result.executionAuthorized!==false||
      !["REVIEW","HOLD","DENY"].includes(result.status)||!Array.isArray(result.receipts))
     throw Error("RESEARCH_RESPONSE_CONTRACT_MISMATCH");
    status=result.status;
    report=result;
   }catch{report={schema:"senda.research.unavailable.v1",reason:"RESEARCH_BACKEND_UNAVAILABLE",executionEnabled:false};}
  }
  await sql.query(`insert into agent_trade_research_receipt
   (user_id,request_id,agent_id,quote_id,status,response)
   values($1,$2,$3,$4,$5,$6::jsonb)
   on conflict(user_id,request_id) do nothing`,
   [context.userId,data.requestId,data.agentId,data.quoteId,status,JSON.stringify(report)]);
  const saved=await sql.query<Stored>(
   "select request_id,agent_id,quote_id,status,response,created_at from agent_trade_research_receipt where user_id=$1 and request_id=$2",
   [context.userId,data.requestId]);
  if(!saved.length)throw Error("RESEARCH_RECEIPT_NOT_PERSISTED");
  return {...saved[0],executionAuthorized:false};
 });
