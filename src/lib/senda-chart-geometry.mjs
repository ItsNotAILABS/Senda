export function viewport(times,step,count=90,right=null){
 if(!times.length||!Number.isFinite(step)||step<=0)return null;
 const first=times[0],last=times.at(-1),span=Math.max(5,Math.min(2000,Number(count)||90))*step;
 const end=Math.max(first+step,Math.min(last+step*5,right??last+step*3));
 return {start:end-span,end,step,count:span/step};
}
export function zoomView(view,anchor,factor){
 const a=Math.max(0,Math.min(1,anchor)),count=Math.max(5,Math.min(2000,view.count*factor));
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
