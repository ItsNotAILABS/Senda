export const SENDA = "https://senda.pocketnova.app";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SOL = "So11111111111111111111111111111111111111112";
export const isAddress = x => typeof x === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(x);
export const number = x => (typeof x === "number" || (typeof x === "string" && x.trim())) && Number.isFinite(Number(x)) ? Number(x) : null;
export const positive = x => number(x) > 0;
export function marketRows(tape, prints) {
  const rows = [];
  for (const r of Array.isArray(tape?.rows) ? tape.rows : []) {
    if (!positive(r.usd) || !r.symbol || !r.id) continue;
    rows.push({id:String(r.id),symbol:String(r.symbol),name:String(r.name || r.symbol),price:Number(r.usd),change:number(r.change24h),mint:isAddress(r.mint)?r.mint:null,lane:r.lane === "solana"?"Solana":"Chain reference",source:r.lane==="solana"?"Jupiter via Senda":"DefiLlama via Senda",quote:r.lane==="solana" && r.sign==="jupiter" && isAddress(r.mint) && r.mint!==USDC});
  }
  for (const r of Array.isArray(prints?.prints) ? prints.prints : []) {
    if (!isAddress(r.mint) || !positive(r.last) || !r.symbol) continue;
    rows.push({id:"pre:"+r.mint,symbol:String(r.symbol),name:String(r.name||r.symbol),price:Number(r.last),change:null,mint:r.mint,lane:"PreStocks",source:"PreStocks via Senda; token or mark reference",quote:r.mint!==USDC});
  }
  return [...new Map(rows.map(x=>[x.id,x])).values()];
}
export function candles(raw, now=Date.now()) {
  if (!Array.isArray(raw)) throw Error("Missing OHLCV array");
  const out=new Map();
  for(const r of raw) {
    if(!Array.isArray(r)||r.length<6||r.slice(0,6).some(x=>typeof x!=="number"||!Number.isFinite(x))) continue;
    const [t,o,h,l,c,v]=r;
    if(!Number.isSafeInteger(t)||t<=0||t*1000>now+60000||Math.min(o,h,l,c)<=0||v<0||h<Math.max(o,c,l)||l>Math.min(o,c,h)) continue;
    out.set(t,{t,o,h,l,c,v});
  }
  return [...out.values()].sort((a,b)=>a.t-b.t);
}
export function quoteIntent(mint,usd,side) {
  if(!isAddress(mint)||mint===USDC||!["buy","sell"].includes(side)||typeof usd!=="number"||!Number.isFinite(usd)||usd<0.01||usd>5000||Math.abs(usd*100-Math.round(usd*100))>1e-7) throw Error("Invalid quote request: use $0.01–$5,000 and cents.");
  return {mint,usd,side};
}
export function quoteReceipt(intent,q,now=Date.now()) {
  const {mint,usd,side}=quoteIntent(intent.mint,intent.usd,intent.side);
  const [input,output]=side==="buy"?[USDC,mint]:[mint,USDC];
  if(q?.side!==side||q.inMint!==input||q.outMint!==output||!positive(q.out)||!/^\d+$/.test(String(q.inAmount))||!/^\d+$/.test(String(q.outAmount))||BigInt(q.inAmount)<=0n||BigInt(q.outAmount)<=0n||!Number.isInteger(q.slippageBps)||q.slippageBps<0||q.slippageBps>100) throw Error("Invalid or mismatched provider quote");
  if(side==="buy"&&BigInt(q.inAmount)!==BigInt(Math.round(usd*1e6))) throw Error("Quote input differs from requested amount");
  return {mint,usd,side,input,output,inAmount:String(q.inAmount),outAmount:String(q.outAmount),out:Number(q.out),slippageBps:q.slippageBps,impact:number(q.priceImpactPct),offered:q.offered===true&&q.listed===true&&q.sane===true,receivedAt:now,expiresAt:now+20000,source:"Senda /api/agent quote_swap; Jupiter indicative quote"};
}
export function quoteFresh(q,now=Date.now()) {return q?.offered===true&&now>=q.receivedAt&&now<q.expiresAt;}
export function route(q,now=Date.now()) {
  if(!quoteFresh(q,now)) throw Error("Refresh the indicative quote first");
  const {mint,side}=quoteIntent(q.mint,q.usd,q.side);
  return "https://jup.ag/swap/"+(side==="buy"?USDC+"-"+mint:mint+"-"+USDC);
}
export function evidence(bars) {
  if(!Array.isArray(bars)||bars.length<2) return null;
  const a=bars[0], b=bars.at(-1);
  return {observations:bars.length,firstTimestamp:a.t,lastTimestamp:b.t,firstClose:a.c,lastClose:b.c,windowReturnPct:(b.c/a.c-1)*100,windowHigh:Math.max(...bars.map(x=>x.h)),windowLow:Math.min(...bars.map(x=>x.l)),volumeUsd:bars.reduce((s,x)=>s+x.v,0)};
}
