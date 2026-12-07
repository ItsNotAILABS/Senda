export function indicators(bars,period=20){
 const alpha=2/(period+1);let ema=null,total=0,weighted=0,vol=0;
 return bars.map((b,i)=>{total+=b.c;if(i>=period)total-=bars[i-period].c;ema=ema===null?b.c:ema+alpha*(b.c-ema);weighted+=b.v;vol+=b.baseVolume;return {t:b.t,sma:i>=period-1?total/period:null,ema:i>=period-1?ema:null,vwap:vol>0?weighted/vol:null};});
}
export function viewport(count,visible,offset){const size=Math.max(1,Math.min(count,Math.round(visible))),end=Math.max(size,Math.min(count,count-Math.round(offset)));return {start:end-size,end};}
