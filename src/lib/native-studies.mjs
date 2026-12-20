// Causal studies of observed, closed, contiguous candles. No synthetic bars.
export function studies(bars,step,period=20,now=Math.floor(Date.now()/1000)){
 if(!Array.isArray(bars)||bars.length>10000||!Number.isSafeInteger(step)||step<60||step>86400||!Number.isInteger(period)||period<2||period>200||!Number.isSafeInteger(now))throw Error("Invalid study input");
 const out={sma:[],ema:[],upper:[],lower:[],atr:[],rsi:[]};
 let window=[],ema=null,atr=null,gain=0,loss=0,moves=0,previous=null,last=null;
 for(const b of bars){
  if(!Number.isSafeInteger(b.t)||b.t<0||b.t%step!==0||last!==null&&b.t<=last||![b.o,b.h,b.l,b.c].every(v=>Number.isFinite(v)&&v>0)||b.h<Math.max(b.o,b.c,b.l)||b.l>Math.min(b.o,b.c,b.h))throw Error("Invalid candle sequence");
  const gap=last!==null&&b.t-last!==step;last=b.t;
  if(b.t+step>now)continue;
  if(gap){window=[];ema=null;atr=null;gain=0;loss=0;moves=0;previous=null;}
  const tr=previous===null?b.h-b.l:Math.max(b.h-b.l,Math.abs(b.h-previous),Math.abs(b.l-previous));
  window.push({c:b.c,tr});if(window.length>period)window.shift();
  if(previous!==null){const d=b.c-previous,g=Math.max(0,d),l=Math.max(0,-d);moves++;if(moves<=period){gain+=g/period;loss+=l/period;}else{gain=(gain*(period-1)+g)/period;loss=(loss*(period-1)+l)/period;}}
  previous=b.c;
  if(window.length===period){const mean=window.reduce((s,x)=>s+x.c,0)/period,sd=Math.sqrt(window.reduce((s,x)=>s+(x.c-mean)**2,0)/period);ema=ema===null?mean:ema+2/(period+1)*(b.c-ema);atr=atr===null?window.reduce((s,x)=>s+x.tr,0)/period:(atr*(period-1)+tr)/period;for(const [k,value] of Object.entries({sma:mean,ema,upper:mean+2*sd,lower:mean-2*sd,atr}))out[k].push({time:b.t,value});}
  if(moves>=period)out.rsi.push({time:b.t,value:loss===0?(gain===0?50:100):100-100/(1+gain/loss)});
 }
 return out;
}
export function mergeHistory(older,newer,limit=5500){
 if(!Array.isArray(older)||!Array.isArray(newer)||!Number.isInteger(limit)||limit<1||limit>10000)throw Error("Invalid history merge");
 const all=new Map();for(const b of [...older,...newer]){if(!Number.isSafeInteger(b.t)||b.t<0)throw Error("Invalid candle timestamp");all.set(b.t,b);}
 return [...all.values()].sort((a,b)=>a.t-b.t).slice(-limit);
}
