export const FRAMES = Object.freeze({"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1H":3600,"2H":7200,"4H":14400,"8H":28800,"12H":43200,"1D":86400});
const raw = s => { if(typeof s!=="string"||!/^\d{1,40}$/.test(s)||BigInt(s)<=0n)throw Error("Invalid raw trade amount"); return BigInt(s); };
const order = (a,b) => a.slot-b.slot||a.index-b.index||a.event-b.event;
const compare = (a,b) => { const n=raw(a.quoteRaw)*raw(b.baseRaw)-raw(b.quoteRaw)*raw(a.baseRaw); return n<0n?-1:n>0n?1:0; };
export function addPrint(prior,p,seconds){
 if(!Object.values(FRAMES).includes(seconds)||!Number.isSafeInteger(p.t)||p.t<=0||![p.slot,p.index,p.event].every(n=>Number.isSafeInteger(n)&&n>=0)||!["buy","sell"].includes(p.side)||!Number.isFinite(p.price)||p.price<=0)throw Error("Invalid trade");
 const base=raw(p.baseRaw),quote=raw(p.quoteRaw),t=Math.floor(p.t/seconds)*seconds;
 const point={slot:p.slot,index:p.index,event:p.event,baseRaw:p.baseRaw,quoteRaw:p.quoteRaw,price:p.price};
 if(prior&&prior.t!==t)throw Error("Bucket mismatch");
 const b=prior?structuredClone(prior):{t,first:point,last:point,high:point,low:point,baseRaw:"0",quoteRaw:"0",buyRaw:"0",sellRaw:"0",trades:0};
 if(order(point,b.first)<0)b.first=point;if(order(point,b.last)>0)b.last=point;
 if(compare(point,b.high)>0)b.high=point;if(compare(point,b.low)<0)b.low=point;
 b.baseRaw=String(BigInt(b.baseRaw)+base);b.quoteRaw=String(BigInt(b.quoteRaw)+quote);
 const side=p.side==="buy"?"buyRaw":"sellRaw";b[side]=String(BigInt(b[side])+quote);b.trades++;
 return b;
}
export function publicBar(b){return {t:b.t,o:b.first.price,h:b.high.price,l:b.low.price,c:b.last.price,v:Number(b.quoteRaw)/1e6,baseRaw:b.baseRaw,quoteRaw:b.quoteRaw,buyRaw:b.buyRaw,sellRaw:b.sellRaw,trades:b.trades,firstSlot:b.first.slot,lastSlot:b.last.slot};}
