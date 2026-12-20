/** Liquify V2 read-only quote quality boundary: no executable liquidity or fills. */
const RAW=/^[1-9][0-9]{0,19}$/;
const MINT=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const LIQUIFY_QUOTE_MAX_AGE_MS=15000;
export const LIQUIFY_QUOTE_MAX_FUTURE_MS=2000;
export const LIQUIFY_QUOTE_CACHE_MAX_MS=3000;

export function assessLiquifyComparison(payload,requested,now=Date.now()){
 if(!requested||!MINT.test(requested.inputMint)||!MINT.test(requested.outputMint)||
    requested.inputMint===requested.outputMint||!RAW.test(requested.amount))
   throw Error("Invalid Liquify comparison request");
 if(!payload||typeof payload!=="object"||payload.schema!=="senda.liquify.compare.v2"||
    payload.executionEnabled!==false||payload.inputMint!==requested.inputMint||
    payload.outputMint!==requested.outputMint||payload.amount!==requested.amount||
    !Array.isArray(payload.routes)||payload.routes.length>12||!Array.isArray(payload.rejected))
   throw Error("Liquify V2 contract mismatch");
 if(!Number.isFinite(now))throw Error("Invalid observation clock");
 const routes=[],rejected=[],seen=new Set();
 for(const item of payload.routes){
  const venue=typeof item?.venue==="string"?item.venue.trim():"";
  const key=venue.toLowerCase();
  if(!venue||venue.length>64||seen.has(key)){
   rejected.push(venue?venue.slice(0,64)+": invalid or duplicate venue":"unnamed venue: invalid");
   continue;
  }
  seen.add(key);
  const at=typeof item.observedAt==="string"?Date.parse(item.observedAt):NaN;
  const age=now-at;
  const valid=item.inputMint===requested.inputMint&&item.outputMint===requested.outputMint&&
   item.inAmount===requested.amount&&typeof item.outAmount==="string"&&RAW.test(item.outAmount)&&
   item.state==="indicative-quote"&&Number.isFinite(at)&&age>=-LIQUIFY_QUOTE_MAX_FUTURE_MS&&
   age<=LIQUIFY_QUOTE_MAX_AGE_MS&&Number.isInteger(item.cacheAgeMs)&&
   item.cacheAgeMs>=0&&item.cacheAgeMs<=LIQUIFY_QUOTE_CACHE_MAX_MS&&
   typeof item.router==="string"&&item.router.trim().length>0&&item.router.length<=100&&
   typeof item.priceSource==="string"&&item.priceSource.trim().length>0&&item.priceSource.length<=120;
  if(!valid){rejected.push(venue+": invalid, stale or mismatched quote");continue;}
  routes.push({venue,inputMint:requested.inputMint,outputMint:requested.outputMint,
    inAmount:requested.amount,outAmount:item.outAmount,observedAt:item.observedAt,
    cacheAgeMs:item.cacheAgeMs,router:item.router,priceSource:item.priceSource,
    state:"indicative-quote"});
 }
 routes.sort((a,b)=>{
  const left=BigInt(a.outAmount),right=BigInt(b.outAmount);
  return left===right?a.venue.localeCompare(b.venue):left>right?-1:1;
 });
 const upstreamRejected=payload.rejected.filter(v=>typeof v==="string"&&v.length>0)
  .slice(0,16).map(v=>v.slice(0,160));
 return {routes,rejected:[...rejected,...upstreamRejected].slice(0,24),
  best:routes[0]??null,inspectedAt:new Date(now).toISOString(),
  note:"Read-only indicative quotes. Highest raw output is not the lowest all-in cost or guaranteed execution."};
}
