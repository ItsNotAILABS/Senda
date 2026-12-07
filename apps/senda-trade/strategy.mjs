// Deterministic, long-only research. Never creates an executable order.
export const SECONDS=Object.freeze({"5m":300,"15m":900,"1H":3600,"4H":14400,"1D":86400});
export function policy(input){
  const p={fast:input?.fast,slow:input?.slow,capital:input?.capital,allocation:input?.allocation,costBps:input?.costBps,maxDrawdown:input?.maxDrawdown};
  const between=(x,a,b)=>typeof x==="number"&&Number.isFinite(x)&&x>=a&&x<=b;
  if(!Number.isInteger(p.fast)||!Number.isInteger(p.slow)||!between(p.fast,2,40)||!between(p.slow,p.fast+1,100)||!between(p.capital,10,1000000)||!between(p.allocation,1,100)||!between(p.costBps,0,500)||!between(p.maxDrawdown,1,100))throw Error("Invalid research policy");
  return p;
}
export function closedBars(bars,tf,now=Date.now()){
  if(!Object.hasOwn(SECONDS,tf)||!Array.isArray(bars)||bars.length>5000)throw Error("Unsupported history");
  const step=SECONDS[tf], end=Math.floor(now/1000);
  const done=bars.filter(b=>b.t+step<=end);
  for(let i=0;i<done.length;i++){
    const b=done[i];
    if(!Number.isSafeInteger(b.t)||b.t<=0||[b.o,b.h,b.l,b.c,b.v].some(x=>typeof x!=="number"||!Number.isFinite(x))||Math.min(b.o,b.h,b.l,b.c)<=0||b.v<0||b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c,b.h))throw Error("Malformed OHLCV");
    if(i&&b.t-done[i-1].t!==step)throw Error("History has a gap or duplicate; no synthetic candles inserted");
  }
  return done;
}
export function sma(bars,i,n){
  if(i<n-1)return null;
  return bars.slice(i-n+1,i+1).reduce((sum,b)=>sum+b.c,0)/n;
}
function signal(bars,i,p){
  const fast=sma(bars,i,p.fast),slow=sma(bars,i,p.slow);
  return fast==null||slow==null?"WARMUP":fast>slow?"LONG_BIAS":"FLAT_BIAS";
}
export function backtest(raw,tf,input,now=Date.now()){
  const p=policy(input),bars=closedBars(raw,tf,now);
  if(bars.length<p.slow+2)throw Error("Insufficient closed candles for strategy");
  let cash=p.capital,units=0,peak=cash,drawdown=0,halted=false,costs=0;
  const fills=[],curve=[],fee=p.costBps/10000;
  // A decision at candle close can only fill on the following candle open.
  for(let i=0;i<bars.length;i++){
    const b=bars[i],prior=i?signal(bars,i-1,p):"WARMUP";
    if(units>0&&(halted||prior==="FLAT_BIAS")){
      const gross=units*b.o, cost=gross*fee;cash+=gross-cost;costs+=cost;
      fills.push({t:b.t,side:"sell",price:b.o,units,cost,reason:halted?"drawdown halt":"flat bias"});units=0;
    }else if(!halted&&units===0&&prior==="LONG_BIAS"){
      const budget=cash*p.allocation/100,gross=budget/(1+fee),cost=gross*fee;
      units=gross/b.o;cash-=gross+cost;costs+=cost;
      fills.push({t:b.t,side:"buy",price:b.o,units,cost,reason:"long bias"});
    }
    const equity=cash+units*b.c;
    peak=Math.max(peak,equity);drawdown=Math.max(drawdown,(peak-equity)/peak*100);
    if(drawdown>=p.maxDrawdown)halted=true;
    curve.push({t:b.t,equity});
  }
  const final=curve.at(-1).equity;
  return {mode:"PAPER_HISTORICAL",policy:p,tf,first:bars[0].t,last:bars.at(-1).t,bars:bars.length,final,returnPct:(final/p.capital-1)*100,benchmarkPct:(bars.at(-1).c/bars[0].c-1)*100,maxDrawdownPct:drawdown,estimatedCosts:costs,halted,openUnits:units, fills,curve,limitations:"Next-open hypothetical fills; fixed cost per side; no liquidity, market impact, taxes, intrabar liquidation or funding model. End equity marked, not necessarily realized."};
}
export function advisor(raw,tf,input,now=Date.now()){
  const p=policy(input),bars=closedBars(raw,tf,now),step=SECONDS[tf];
  if(bars.length<p.slow+1)throw Error("Insufficient closed history");
  const b=bars.at(-1);
  if(now/1000-(b.t+step)>step*2)throw Error("Latest completed candle is stale");
  return {mode:"RESEARCH_ONLY",signal:signal(bars,bars.length-1,p),fast:sma(bars,bars.length-1,p.fast),slow:sma(bars,bars.length-1,p.slow),candle:b.t,close:b.c,policy:p,authority:"NONE",expiresAt:(b.t+step*3)*1000};
}
