const MAX_INTERVALS=10000000;
export function viewport(times,step,count=90,right=null){
 if(!times.length||!Number.isFinite(step)||step<=0)return null;
 const first=times[0],last=times.at(-1),span=Math.max(5,Math.min(MAX_INTERVALS,Number(count)||90))*step;
 const end=Math.max(first+step,Math.min(last+step*5,right??last+step*3));
 return {start:end-span,end,step,count:span/step};
}
export function zoomView(view,anchor,factor){
 const a=Math.max(0,Math.min(1,anchor)),count=Math.max(5,Math.min(MAX_INTERVALS,view.count*factor));
 const at=view.start+(view.end-view.start)*a;
 return {count,right:at+(1-a)*count*view.step};
}
export function priceBounds(rows,log=false){
 const lo=Math.min(...rows.map(b=>b.low)),hi=Math.max(...rows.map(b=>b.high));
 if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<=0||hi<lo)return null;
 if(log){const a=Math.log(lo),b=Math.log(hi),p=Math.max((b-a)*.07,.0001);return {low:a-p,high:b+p};}
 const p=Math.max((hi-lo)*.07,hi*.0001);return {low:Math.max(0,lo-p),high:hi+p};
}
export function contiguousSegments(rows,step){
 const out=[];for(const r of rows){const last=out.at(-1);if(last&&r.time-last.at(-1).time===step)last.push(r);else out.push([r]);}return out;
}
// Fit elapsed time, not number of rows.
export function fitView(times,step){
 if(!Array.isArray(times)||!times.length||!Number.isFinite(step)||step<=0||!times.every((t,i)=>Number.isFinite(t)&&(i===0||t>=times[i-1])))return {count:90,right:null};
 return {count:Math.max(5,Math.min(MAX_INTERVALS,Math.ceil((times.at(-1)-times[0])/step)+4)),right:null};
}
export function studyAt(points,time){
 if(!Number.isSafeInteger(time))return undefined;
 let l=0,r=points.length-1;
 while(l<=r){const m=(l+r)>>1,p=points[m];if(p.time===time)return p.value;if(p.time<time)l=m+1;else r=m-1;}
 return undefined;
}
