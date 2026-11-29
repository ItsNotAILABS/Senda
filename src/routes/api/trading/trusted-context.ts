import {createFileRoute} from "@tanstack/react-router";
import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {getSql,dbSource} from "@/lib/db";

const payload=z.object({
 schema:z.literal("senda.trusted-context.request.v1"),
 tenantId:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
 agentId:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
 quoteId:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
 requestId:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
 venue:z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/),
 mint:z.string().regex(/^(?:[1-9A-HJ-NP-Za-km-z]{32,44}|[A-Z][A-Z0-9._:-]{1,31})$/)
});
const deny=(code:string,status=503)=>Response.json({schema:"senda.trusted-context.error.v1",error:code},{status,headers:{"cache-control":"no-store"}});
function validToken(header:string|null,expected:string|undefined){
 if(!expected||expected.length<32||!header?.startsWith("Bearer "))return false;
 return timingSafeEqual(createHash("sha256").update(header.slice(7)).digest(),
  createHash("sha256").update(expected).digest());
}
type Policy={mode:string;allowed_venue:string;allowed_mint:string;
 max_order_usd:string;max_daily_turnover_usd:string;revision:number};
type Market={source_id:string;source_receipt_sha256:string;
 quote_observed_ms:string;oracle_observed_ms:string;spread_bps:string;
 liquidity_usd:string;oracle_healthy:boolean;market_halted:boolean;reduce_only_verified:boolean};
type Portfolio={equity_usd:string;day_start_equity_usd:string;peak_equity_usd:string;
 exposure_usd:string;daily_turnover_usd:string;reserved_usd:string;
 open_orders:number;source_receipt_sha256:string};
export const Route=createFileRoute("/api/trading/trusted-context")({
 server:{handlers:{
  POST:async({request})=>{
   if(!validToken(request.headers.get("authorization"),process.env.SENDA_TRUSTED_CONTEXT_TOKEN))
    return deny("UNAUTHORIZED",401);
   if(dbSource!=="neon"||process.env.VITE_AUTH_ENABLED==="false")
    return deny("PRODUCTION_AUTH_AND_DATABASE_REQUIRED");
   const signingKey=process.env.PARRALAX_EVIDENCE_HMAC_KEY;
   const issuer=process.env.PARRALAX_EVIDENCE_ISSUER;
   if(!signingKey||signingKey.length<32||!issuer||!/^[A-Za-z0-9._:-]{1,128}$/.test(issuer))
    return deny("SIGNING_KEY_UNAVAILABLE");
   let input:z.infer<typeof payload>;
   try{
    const text=await request.text();
    if(text.length>8192)return deny("REQUEST_TOO_LARGE",413);
    input=payload.parse(JSON.parse(text));
   }catch{return deny("INVALID_REQUEST",400)}
   try{
    const sql=await getSql();
    const policies=await sql.query<Policy>(
     "select mode,allowed_venue,allowed_mint,max_order_usd::text,max_daily_turnover_usd::text,revision from agent_trade_governance where user_id=$1 and agent_id=$2",
     [input.tenantId,input.agentId]);
    const policy=policies[0];
    if(!policy||policy.mode!=="propose"||policy.allowed_venue!==input.venue||
      policy.allowed_mint!==input.mint) return deny("POLICY_NOT_ELIGIBLE",403);
    const markets=await sql.query<Market>(`
      select source_id,source_receipt_sha256,
       (extract(epoch from quote_observed_at)*1000)::bigint::text as quote_observed_ms,
       (extract(epoch from oracle_observed_at)*1000)::bigint::text as oracle_observed_ms,
       spread_bps::text,liquidity_usd::text,oracle_healthy,market_halted,reduce_only_verified
      from agent_trade_market_evidence
      where user_id=$1 and agent_id=$2 and quote_id=$3 and venue=$4 and mint=$5
       and quote_observed_at>=now()-interval '2 seconds'
       and oracle_observed_at>=now()-interval '3 seconds'
       and verified_at>=now()-interval '3 seconds'`,
      [input.tenantId,input.agentId,input.quoteId,input.venue,input.mint]);
    const portfolios=await sql.query<Portfolio>(`
      select equity_usd::text,day_start_equity_usd::text,peak_equity_usd::text,
       exposure_usd::text,daily_turnover_usd::text,reserved_usd::text,
       open_orders,source_receipt_sha256
      from agent_trade_portfolio_evidence
      where user_id=$1 and agent_id=$2 and reconciled_at>=now()-interval '5 seconds'`,
      [input.tenantId,input.agentId]);
    const market=markets[0],portfolio=portfolios[0];
    if(!market||!portfolio)return deny("MARKET_OR_ACCOUNT_EVIDENCE_STALE");
    const toNumber=(n:string)=>Number(n);
    const evidenceNumbers=[market.spread_bps,market.liquidity_usd,market.quote_observed_ms,
      market.oracle_observed_ms,portfolio.equity_usd,portfolio.day_start_equity_usd,
      portfolio.peak_equity_usd,portfolio.exposure_usd,portfolio.daily_turnover_usd,portfolio.reserved_usd];
    if(evidenceNumbers.some(value=>!Number.isFinite(Number(value)))||
     Number(portfolio.equity_usd)<=0||Number(portfolio.day_start_equity_usd)<=0||
     Number(portfolio.peak_equity_usd)<=0||
     !/^[a-f0-9]{64}$/.test(market.source_receipt_sha256)||
     !/^[a-f0-9]{64}$/.test(portfolio.source_receipt_sha256))
     return deny("UNVERIFIED_RECONCILIATION");
    const maxOrder=toNumber(policy.max_order_usd);
    const maxTurnover=toNumber(policy.max_daily_turnover_usd);
    const body={
     schema:"senda.signed-context.v1",issuer,
     tenantId:input.tenantId,agentId:input.agentId,quoteId:input.quoteId,requestId:input.requestId,
     venue:input.venue,mint:input.mint,issuedAt:Date.now(),
     portfolio:{equityUsd:toNumber(portfolio.equity_usd),
      dayStartEquityUsd:toNumber(portfolio.day_start_equity_usd),
      peakEquityUsd:toNumber(portfolio.peak_equity_usd),
      exposureUsd:toNumber(portfolio.exposure_usd),dailyTurnoverUsd:toNumber(portfolio.daily_turnover_usd),
      reservedUsd:toNumber(portfolio.reserved_usd),openOrders:portfolio.open_orders},
     limits:{allowedVenues:[input.venue],allowedMints:[input.mint],
      allowedSides:input.venue==="jupiter"?["buy","sell"]:["long","short","close","reduce"],
      maxOrderUsd:maxOrder,maxGrossUsd:Math.min(maxTurnover,maxOrder*4),
      maxTurnoverUsd:maxTurnover,maxDailyLossPct:0.03,maxDrawdownPct:0.06,
      maxLeverage:input.venue==="jupiter"?1:3,maxImpactBps:50,maxSpreadBps:75,
      maxQuoteAgeMs:2500,maxOracleAgeMs:3000,maxOpenOrders:2,minLiquidityUsd:250000},
     market:{oracleHealthy:market.oracle_healthy,halted:market.market_halted,
      liquidityUsd:toNumber(market.liquidity_usd),spreadBps:toNumber(market.spread_bps),
      oracleObservedAtMs:toNumber(market.oracle_observed_ms)},
     evidence:{quoteId:input.quoteId,issuerId:issuer,issuerPolicyVersion:"parralax.pretrade.v1",
      observedAtMs:toNumber(market.quote_observed_ms),reduceOnlyVerified:market.reduce_only_verified,
      sourceId:market.source_id,sourceReceiptSha256:market.source_receipt_sha256,
      portfolioReceiptSha256:portfolio.source_receipt_sha256}
    };
    const signature=createHmac("sha256",signingKey).update(JSON.stringify(body)).digest("hex");
    return Response.json({...body,signature},{headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
   }catch{return deny("TRUSTED_EVIDENCE_UNAVAILABLE")}
  }
 }}
});
