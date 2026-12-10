const SCALE=10n**18n;
const raw=s=>{if(typeof s!=="string"||!/^\d{1,40}$/.test(s)||BigInt(s)<=0n)throw Error("Invalid trade amount");return BigInt(s);};
const order=(a,b)=>a.slot-b.slot||a.index-b.index||a.event-b.event;
export function flow(prints,decimals,count=prints.length){
 if(!Array.isArray(prints)||prints.length>2000||!Number.isInteger(decimals)||decimals<0||decimals>18||!Number.isInteger(count)||count<0||count>prints.length)throw Error("Invalid flow input");
 const ids=new Set(),positions=new Set();
 for(const p of prints){if(typeof p.id!=="string"||ids.has(p.id)||!["buy","sell"].includes(p.side)||![p.slot,p.index,p.event,p.t].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error("Invalid or duplicate print");const k=[p.slot,p.index,p.event].join(":");if(positions.has(k))throw Error("Duplicate event position");positions.add(k);ids.add(p.id);raw(p.baseRaw);raw(p.quoteRaw);}
 const ordered=prints.slice().sort(order),rows=ordered.slice(0,count);
 const mul=10n**BigInt(decimals)*SCALE,price=p=>raw(p.quoteRaw)*mul/(raw(p.baseRaw)*1000000n);
 let buy=0n,sell=0n,base=0n,lo=null,hi=null;
 // Fixed bins across the entire captured window; replay changes only observed volume.
 for(const p of ordered){const v=price(p);lo=lo===null||v<lo?v:lo;hi=hi===null||v>hi?v:hi;}
 for(const p of rows){const q=raw(p.quoteRaw);base+=raw(p.baseRaw);if(p.side==="buy")buy+=q;else sell+=q;}
 const total=buy+sell,delta=buy-sell;
 const tick=lo===null?1n:((hi-lo)/24n+1n),levels=new Map();
 let cumulative=0n;const replay=[];
 for(const p of rows){const q=raw(p.quoteRaw),v=price(p),k=v/tick*tick,level=levels.get(k)||{buy:0n,sell:0n,trades:0};level[p.side]+=q;level.trades++;levels.set(k,level);cumulative+=p.side==="buy"?q:-q;replay.push({id:p.id,priceAtoms:String(v),deltaRaw:String(cumulative)});}
 return {count:rows.length,baseRaw:String(base),buyRaw:String(buy),sellRaw:String(sell),quoteRaw:String(total),deltaRaw:String(delta),vwapNumerator:String(total*10n**BigInt(decimals)),vwapDenominator:String(base*1000000n),vwapAtoms:base?String(total*mul/(base*1000000n)):null,imbalanceBps:total?Number(delta*10000n/total):null,tickAtoms:String(tick),levels:[...levels].sort((a,b)=>a[0]>b[0]?-1:a[0]<b[0]?1:0).map(([k,v])=>({priceAtoms:String(k),buyRaw:String(v.buy),sellRaw:String(v.sell),deltaRaw:String(v.buy-v.sell),trades:v.trades})),replay};
}
export function formatAtoms(value,decimals){
 const x=BigInt(value),negative=x<0n,n=negative?-x:x,d=10n**BigInt(decimals),tail=String(n%d).padStart(decimals,"0").replace(/0+$/,"");
 return (negative?"-":"")+String(n/d)+(tail?"."+tail:"");
}
export function reconcile(result,expected){
 if(!expected)return "UNKNOWN";
 return result.count===expected.trades&&["baseRaw","quoteRaw","buyRaw","sellRaw"].every(k=>result[k]===expected[k])?"MATCH":"MISMATCH";
}
