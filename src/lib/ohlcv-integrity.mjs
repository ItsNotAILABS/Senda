// Market observations only: never substitute a missing open/high/low from a mark.
export function strictBar(row,now=Math.floor(Date.now()/1000)){
 const {time,open,high,low,close,volume}=row??{};
 if(!Number.isSafeInteger(time)||time<=0||time>now||![open,high,low,close].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0)||high<Math.max(open,close,low)||low>Math.min(open,close,high)||volume!==undefined&&(!Number.isFinite(volume)||volume<0))return null;
 return {time,open,high,low,close,...(volume!==undefined?{volume}:{})};
}
export function strictSeries(rows,now=Math.floor(Date.now()/1000)){
 const byTime=new Map(),conflicts=new Set();
 for(const row of rows){const b=strictBar(row,now);if(!b||conflicts.has(b.time))continue;const old=byTime.get(b.time);if(old&&JSON.stringify(old)!==JSON.stringify(b)){byTime.delete(b.time);conflicts.add(b.time);}else byTime.set(b.time,b);}
 return [...byTime.values()].sort((a,b)=>a.time-b.time);
}
export function freshTail(rows,step,now=Math.floor(Date.now()/1000)){
 return Number.isInteger(step)&&step>0&&rows.length>0&&rows.at(-1).time<=now&&now-rows.at(-1).time<=3*step;
}
// Provider timestamps may be seconds or milliseconds, never infer price fields.
export function epochSeconds(value){
 if(typeof value!=="number"||!Number.isSafeInteger(value)||value<=0)return NaN;
 return value>=1e12?Math.floor(value/1000):value;
}
export function contiguousTail(rows,step,count=21){
 if(!Number.isInteger(step)||step<=0||!Number.isInteger(count)||count<2||rows.length<count)return false;
 const tail=rows.slice(-count);
 return tail.every((b,i)=>Number.isSafeInteger(b.time)&&b.time%step===0&&(i===0||b.time-tail[i-1].time===step));
}
