import {test} from "node:test";
import assert from "node:assert/strict";
import {createWakeLoop,connectWakeSocket} from "./market-wake.mjs";
test("notification bursts coalesce and stop waits for active cycle",async()=>{
 let calls=0,active=0,peak=0,release;const entered=[];
 const loop=createWakeLoop({interval:10000,minDelay:0,cycle:async()=>{calls++;active++;peak=Math.max(peak,active);entered.shift()?.();await new Promise(r=>{release=r;});active--;}});
 try{const first=new Promise(r=>entered.push(r));loop.start();await first;for(let i=0;i<100;i++)loop.wake();const second=new Promise(r=>entered.push(r));release();await second;const stopped=loop.stop();release();await stopped;assert.equal(calls,2);assert.equal(peak,1);}finally{release?.();await loop.stop();}
});
test("unacknowledged and unrelated notifications cannot wake indexing",()=>{let ws,wakes=0;class Fake{constructor(){ws=this;this.events={};this.sent=[];}addEventListener(k,f){this.events[k]=f;}send(v){this.sent.push(JSON.parse(v));}close(){this.events.close?.();}emit(k,v){this.events[k]?.(v);}}const conn=connectWakeSocket({url:"wss://example.test",pools:["pool"],Socket:Fake,wake:()=>wakes++});try{ws.emit("open");assert.equal(ws.sent[0].params[1].commitment,"finalized");const emit=m=>ws.emit("message",{data:JSON.stringify({jsonrpc:"2.0",...m})});const notice={method:"logsNotification",params:{subscription:7,result:{context:{slot:42},value:{err:null}}}};emit(notice);assert.equal(wakes,0);emit({id:1,result:7});emit(notice);emit({...notice,params:{...notice.params,subscription:9}});assert.equal(wakes,2);}finally{conn.stop();}});
