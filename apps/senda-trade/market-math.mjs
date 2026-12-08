// Presentation analytics over observed prints, never a complete venue tape.
export function windowOf(bars,step,span,offset=0){
 if(!bars.length)return null;
 if(!Number.isFinite(step)||step<=0||!Number.isFinite(span)||!Number.isFinite(offset))throw Error("Invalid time scale");
 const first=bars[0].t,last=bars.at(-1).t;
 const count=Math.max(2,Math.min(400,Math.round(span)));
 const width=count*step;
 const maxOffset=Math.max(0,last-first+step-width);
 const end=last+step-Math.min(maxOffset,Math.max(0,offset)*step);
 return {start:end-width,end,step,count};
}
export function heikin(bars,step){
 let prior=null;
 return bars.map(b=>{const c=(b.o+b.h+b.l+b.c)/4,o=prior&&b.t-prior.t===step?(prior.o+prior.c)/2:(b.o+b.c)/2;
 const row={...b,o,c,h:Math.max(b.h,o,c),l:Math.min(b.l,o,c)};prior=row;return row;});
}
export function profile(prints,low,high,count=24){
 if(!Number.isFinite(low)||!Number.isFinite(high)||!(high>low)||!Number.isInteger(count)||count<1||count>100)throw Error("Invalid profile range");
 const size=(high-low)/count,rows=Array.from({length:count},(_,i)=>({low:low+i*size,high:low+(i+1)*size,buy:0,sell:0,trades:0}));
 for(const p of prints){if(!Number.isFinite(p.price)||!Number.isFinite(p.notional)||p.notional<=0||p.price<low||p.price>high||!["buy","sell"].includes(p.side))continue;
 const row=rows[Math.min(count-1,Math.floor((p.price-low)/size))];row[p.side]+=p.notional;row.trades++;}
 return rows;
}
export function deltaSeries(bars){let cumulative=0;return bars.map(b=>{const delta=b.buyVolume-b.sellVolume;cumulative+=delta;return {t:b.t,delta,cumulative};});}
export function fibLevels(a,b){return [0,.236,.382,.5,.618,.786,1].map(r=>({ratio:r,price:b+(a-b)*r}));}
export function zoomAt(span,offset,anchor,factor){
 const next=Math.max(4,Math.min(400,Math.round(span*factor)));
 return {span:next,offset:Math.max(0,offset+(span-next)*(1-anchor))};
}
