import {flow} from "./order-flow.mjs";
// Descriptive captured-swap statistics, not depth, causal impact or forecasts.
export function microstructure(prints,decimals,seconds){
 if(!Number.isSafeInteger(seconds)||seconds<1||seconds>86400)throw Error("Invalid observation window");
 const totals=flow(prints,decimals),rows=prints.slice().sort((a,b)=>a.slot-b.slot||a.index-b.index||a.event-b.event);
 let previous=null,variance=0,mean=0,m2=0,weight=0,signed=0,absolute=0,returns=0;
 for(const p of rows){
  const b=Number(p.baseRaw)/10**decimals,q=Number(p.quoteRaw)/1e6,px=q/b,log=Math.log(px);
  if(!Number.isFinite(log)||!Number.isFinite(b)||b<=0)throw Error("Invalid observed price");
  if(previous!==null){const d=log-previous;variance+=d*d;absolute+=Math.abs(d);signed+=(p.side==="buy"?1:-1)*d;returns++;}previous=log;
  const total=weight+b,delta=px-mean;mean+=delta*b/total;m2+=b*delta*(px-mean);weight=total;
 }
 return {count:totals.count,tradesPerMinute:totals.count*60/seconds,realizedLogVariationPct:returns?100*Math.sqrt(variance):null,weightedPriceDeviation:weight?Math.sqrt(Math.max(0,m2/weight)):null,absoluteMoveBps:returns?absolute/returns*10000:null,signedMoveBps:returns?signed/returns*10000:null};
}
