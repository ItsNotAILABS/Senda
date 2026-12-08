export function indicators(bars,period=20){
 const alpha=2/(period+1);let ema=null,total=0,weighted=0,vol=0;
 return bars.map((b,i)=>{total+=b.c;if(i>=period)total-=bars[i-period].c;ema=ema===null?b.c:ema+alpha*(b.c-ema);weighted+=b.v;vol+=b.baseVolume;const sma=i>=period-1?total/period:null;const sd=sma===null?null:Math.sqrt(bars.slice(i-period+1,i+1).reduce((s,x)=>s+(x.c-sma)**2,0)/period);return {t:b.t,sma,ema:i>=period-1?ema:null,vwap:vol>0?weighted/vol:null,upper:sd===null?null:sma+2*sd,lower:sd===null?null:sma-2*sd};});
}
export function viewport(count,visible,offset){const size=Math.max(1,Math.min(count,Math.round(visible))),end=Math.max(size,Math.min(count,count-Math.round(offset)));return {start:end-size,end};}
export function oscillators(bars){
 let fast=null,slow=null,signal=null,gain=0,loss=0;
 return bars.map((b,i)=>{
  fast=fast===null?b.c:fast+(b.c-fast)*2/13;slow=slow===null?b.c:slow+(b.c-slow)*2/27;
  const macd=fast-slow;signal=signal===null?macd:signal+(macd-signal)*2/10;
  if(i){const delta=b.c-bars[i-1].c,g=Math.max(delta,0),l=Math.max(-delta,0);if(i<=14){gain+=g/14;loss+=l/14;}else{gain=(gain*13+g)/14;loss=(loss*13+l)/14;}}
  return {t:b.t,rsi:i<14?null:loss===0?(gain===0?50:100):100-100/(1+gain/loss),macd:i>=25?macd:null,signal:i>=33?signal:null,hist:i>=33?macd-signal:null};
 });
}
