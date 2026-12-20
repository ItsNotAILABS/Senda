import {forwardRef,useEffect,useImperativeHandle,useRef,useState,type PointerEvent as PE} from "react";
import type {ChartHandle,ChartLine} from "@/components/candle-chart";
import type {DerivBar} from "@/lib/deriv-book";
import {viewport,zoomView,priceBounds,contiguousSegments,fitView,type View} from "@/lib/senda-chart-geometry.mjs";
type Props={bars:DerivBar[];precision:number;levels?:number[];band?:{low:number;high:number}|null;overlays?:ChartLine[];kind?:"candles"|"line"|"volume";vivid?:boolean;dayOpen?:number;fitKey?:string;onFrame?:()=>void;className?:string;onHover?:(b:DerivBar|null)=>void;onSelect?:(b:DerivBar|null)=>void;step?:number;log?:boolean};
type Scale={view:View;x:(t:number)=>number;y:(p:number)=>number;time:(x:number)=>number;price:(y:number)=>number;left:number;right:number;top:number;bottom:number;w:number;h:number};
export const SendaCanvasChart=forwardRef<ChartHandle,Props>(function SendaCanvasChart(props,ref){
 const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),scale=useRef<Scale|null>(null),state=useRef({count:90,right:null as number|null}),cursor=useRef<{x:number;y:number}|null>(null),drag=useRef<{x:number;right:number;moved:boolean}|null>(null),raf=useRef(0);
 const current=useRef(props);current.current=props;
 const [log,setLog]=useState(false);const logRef=useRef(false);logRef.current=props.log??log;
 function paint(){
  const p=current.current,el=canvas.current;if(!el)return;const w=el.clientWidth,h=el.clientHeight;if(w<100||h<80)return;
  const d=Math.min(3,window.devicePixelRatio||1);if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d);}
  const c=el.getContext("2d");if(!c)return;c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);c.fillStyle="#080d14";c.fillRect(0,0,w,h);c.font="11px ui-monospace, monospace";scale.current=null;
  const rows=p.bars.filter(b=>Number.isFinite(b.time)&&[b.open,b.high,b.low,b.close].every(x=>Number.isFinite(x)&&x>0)).slice().sort((a,b)=>a.time-b.time);
  const times=rows.map(b=>b.time),diffs=times.slice(1).map((t,i)=>t-times[i]).filter(x=>x>0),step=p.step??(diffs.length?Math.min(...diffs):900);
  const view=viewport(times,step,state.current.count,state.current.right);
  if(!view){c.fillStyle="#8492a4";c.fillText("No market observations",16,30);return;}
  const shown=rows.filter(b=>b.time>=view.start&&b.time<view.end),nearest=rows.reduce((a,b)=>Math.abs(b.time-view.end)<Math.abs(a.time-view.end)?b:a,rows[0]),bounds=priceBounds(shown.length?shown:[nearest],logRef.current);
  if(!bounds){c.fillStyle="#8492a4";c.fillText("No observations in this time range",16,30);return;}
  const left=8,right=w-88,top=12,bottom=h-(p.kind==="volume"?28:Math.max(62,h*.23)),pw=right-left,ph=bottom-top;
  if(pw<=0||ph<=0)return;
  const trans=(v:number)=>logRef.current?Math.log(v):v,inv=(v:number)=>logRef.current?Math.exp(v):v;
  const x=(t:number)=>left+(t-view.start)/(view.end-view.start)*pw,y=(v:number)=>top+(bounds.high-trans(v))/(bounds.high-bounds.low)*ph;
  const time=(xx:number)=>view.start+(xx-left)/pw*(view.end-view.start),price=(yy:number)=>inv(bounds.high-(yy-top)/ph*(bounds.high-bounds.low));
  scale.current={view,x,y,time,price,left,right,top,bottom,w,h};
  const line=(x1:number,y1:number,x2:number,y2:number,color:string)=>{if(![x1,y1,x2,y2].every(Number.isFinite))return;c.strokeStyle=color;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();};
  const fmt=(v:number)=>v.toLocaleString("en-US",{maximumFractionDigits:Math.min(14,Math.max(2,p.precision))});
  const maxV=Math.max(1,...shown.map(b=>b.volume??0));
  for(let i=0;i<=5;i++){const yy=top+ph*i/5;line(left,yy,right,yy,"#233040");c.fillStyle="#92a2b6";c.fillText(fmt(p.kind==="volume"?maxV*(1-i/5):price(yy)),right+5,yy+4);}
  for(let i=0;i<=4;i++){const xx=left+pw*i/4;line(xx,top,xx,h-25,"#1a2634");c.fillStyle="#92a2b6";c.fillText(new Date(time(xx)*1000).toISOString().slice(5,16).replace("T"," "),Math.min(w-105,xx),h-8);}
  c.save();c.beginPath();c.rect(left,top,pw,h-top-25);c.clip();
  const bw=Math.max(1,Math.min(30,pw/view.count*.7)),vTop=p.kind==="volume"?top:bottom+7,vBottom=h-26;
  for(const b of shown){const xx=x(b.time),color=b.close>=b.open?"#16b69a":"#f35b78";c.fillStyle=color;
   if(p.kind!=="volume"&&p.kind!=="line"){line(xx,y(b.high),xx,y(b.low),color);c.fillRect(xx-bw/2,Math.min(y(b.open),y(b.close)),bw,Math.max(1,Math.abs(y(b.open)-y(b.close))));}
   if((b.volume??0)>0){c.globalAlpha=.58;const vh=(b.volume??0)/maxV*(vBottom-vTop);c.fillRect(xx-bw/2,vBottom-vh,bw,vh);c.globalAlpha=1;}
  }
  if(p.kind==="line")for(const seg of contiguousSegments(shown,step)){c.beginPath();c.strokeStyle="#58d9ed";seg.forEach((b,i)=>i?c.lineTo(x(b.time),y(b.close)):c.moveTo(x(b.time),y(b.close)));c.stroke();if(seg.length===1){c.fillStyle="#58d9ed";c.fillRect(x(seg[0].time)-1,y(seg[0].close)-1,3,3);}}
  if(p.kind!=="volume"){
   if(p.band&&p.band.low>0&&p.band.high>p.band.low){c.fillStyle="#16b69a20";c.fillRect(left,y(p.band.high),pw,y(p.band.low)-y(p.band.high));}
   for(const n of [...(p.levels??[]),p.dayOpen??0].filter(n=>n>0)){c.setLineDash([4,4]);line(left,y(n),right,y(n),"#f2c26f");c.setLineDash([]);}
   for(const o of p.overlays??[]){const values=o.points.filter(v=>v.time>=view.start&&v.time<view.end&&v.value>0);for(const seg of contiguousSegments(values,step)){c.beginPath();c.strokeStyle=o.color;seg.forEach((v,i)=>i?c.lineTo(x(v.time),y(v.value)):c.moveTo(x(v.time),y(v.value)));c.stroke();}}
  }
  c.restore();
  if(!shown.length){c.fillStyle="#8492a4";c.fillText("No observed candles in this interval",left+12,top+20);}
  const pos=cursor.current;if(pos&&pos.x>=left&&pos.x<=right&&pos.y>=top&&pos.y<=h-25){line(pos.x,top,pos.x,h-25,"#70859a");line(left,pos.y,right,pos.y,"#70859a");c.fillStyle="#dce5ee";if(p.kind!=="volume")c.fillText(fmt(price(pos.y)),right+4,pos.y);}
  p.onFrame?.();
 }
 function render(){if(!raf.current)raf.current=requestAnimationFrame(()=>{raf.current=0;paint();});}
 useImperativeHandle(ref,()=>({png:()=>canvas.current?.toDataURL("image/png")??null,locate:(t,p)=>{const s=scale.current;if(!s||p<=0||current.current.kind==="volume")return null;return {x:s.x(t),y:s.y(p)};},read:(x,y)=>{const s=scale.current;if(!s||x<s.left||x>s.right||y<s.top||y>s.bottom||current.current.kind==="volume")return null;const t=Math.round(s.time(x)/s.view.step)*s.view.step;return {time:t,price:s.price(y)};}}),[]);
 useEffect(()=>{state.current={count:90,right:null};cursor.current=null;render();},[props.fitKey]);
 useEffect(()=>{render();},[props.bars,props.kind,props.overlays,props.levels,props.band,props.dayOpen,props.precision,props.step,props.log,log]);
 useEffect(()=>{const el=canvas.current;if(!el)return;const ro=new ResizeObserver(render);ro.observe(el);
  const wheel=(e:WheelEvent)=>{const s=scale.current;if(!s)return;e.preventDefault();const anchor=(e.offsetX-s.left)/(s.right-s.left),z=zoomView(s.view,anchor,e.deltaY>0?1.18:.85);state.current=z;render();};
  el.addEventListener("wheel",wheel,{passive:false});render();return()=>{ro.disconnect();el.removeEventListener("wheel",wheel);cancelAnimationFrame(raf.current);raf.current=0;};
 },[]);
 function pos(e:PE<HTMLCanvasElement>){const rect=e.currentTarget.getBoundingClientRect();return {x:e.clientX-rect.left,y:e.clientY-rect.top};}
 function move(e:PE<HTMLCanvasElement>){const s=scale.current;if(!s)return;const at=pos(e);cursor.current=at;if(drag.current){if(Math.abs(at.x-drag.current.x)>4)drag.current.moved=true;if(drag.current.moved)state.current.right=drag.current.right-(at.x-drag.current.x)/(s.right-s.left)*(s.view.end-s.view.start);}const t=Math.round(s.time(at.x)/s.view.step)*s.view.step;current.current.onHover?.(current.current.bars.find(b=>b.time===t)??null);render();}
 return <div ref={root} className={`relative w-full min-w-0 ${props.className??"h-[360px]"}`}><canvas ref={canvas} aria-label="SENDA financial chart" className="absolute inset-0 h-full w-full touch-none" onPointerDown={e=>{if(e.button!==0||!scale.current)return;drag.current={x:pos(e).x,right:scale.current.view.end,moved:false};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={move} onPointerUp={e=>{const s=scale.current,start=drag.current,at=pos(e);drag.current=null;if(!s||!start||start.moved||Math.abs(at.x-start.x)>4||at.x<s.left||at.x>s.right||at.y<s.top||at.y>s.bottom)return;const t=Math.round(s.time(at.x)/s.view.step)*s.view.step;current.current.onSelect?.(current.current.bars.find(b=>b.time===t)??null);}} onPointerCancel={()=>{drag.current=null;}} onPointerLeave={()=>{cursor.current=null;current.current.onHover?.(null);render();}}/><div className="absolute bottom-7 right-1 flex gap-1"><button type="button" className="rounded bg-[#182330] px-1.5 py-1 text-[10px] text-white/70" onClick={()=>{state.current={count:90,right:null};render();}}>Latest</button><button type="button" className="rounded bg-[#182330] px-1.5 py-1 text-[10px] text-white/70" onClick={()=>{const times=current.current.bars.map(b=>b.time).filter(Number.isFinite).sort((a,b)=>a-b);state.current=fitView(times,scale.current?.view.step??current.current.step??900);render();}}>Fit</button>{props.kind!=="volume"&&props.log===undefined?<button type="button" aria-pressed={log} className="rounded bg-[#182330] px-1.5 py-1 text-[10px] text-white/70" onClick={()=>setLog(v=>!v)}>{log?"Log":"Lin"}</button>:null}</div></div>;
});
