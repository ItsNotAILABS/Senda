// Notifications are wake hints only. The finalized RPC index remains authoritative.
export function createWakeLoop({cycle,interval=15000,minDelay=1000,onError=()=>{},clock=Date.now}){
 let stopped=false,running=null,timer=null,dirty=false,lastStart=-Infinity;
 function schedule(ms){if(timer!==null)return;timer=setTimeout(()=>{timer=null;run();},ms);}
 function run(){if(stopped||running)return;clearTimeout(timer);timer=null;dirty=false;lastStart=clock();running=Promise.resolve().then(cycle).catch(onError).finally(()=>{running=null;if(!stopped)schedule(dirty?Math.max(0,minDelay-(clock()-lastStart)):interval);});}
 function wake(){if(stopped||dirty)return;dirty=true;if(!running){clearTimeout(timer);timer=null;schedule(Math.max(0,minDelay-(clock()-lastStart)));}}
 return {start:run,wake,async stop(){stopped=true;clearTimeout(timer);timer=null;await running;}};
}
export function connectWakeSocket({url,pools,wake,Socket=globalThis.WebSocket,onState=()=>{},retryMs=5000}){
 const endpoint=new URL(url);if(endpoint.protocol!=="wss:"||endpoint.username||endpoint.password)throw Error("WSS required");
 if(!Array.isArray(pools)||pools.length<1||pools.length>20||new Set(pools).size!==pools.length)throw Error("Invalid subscriptions");
 let stopped=false,socket=null,retry=null,deadline=null;
 function connect(){if(stopped)return;let ws;try{ws=new Socket(endpoint.href);}catch{onState("disconnected");retry=setTimeout(connect,retryMs);return;}socket=ws;const pending=new Set(pools.map((_,i)=>i+1)),accepted=new Set();onState("connecting");
 deadline=setTimeout(()=>ws.close(),15000);
 ws.addEventListener("open",()=>{if(stopped||socket!==ws)return;try{pools.forEach((pool,i)=>ws.send(JSON.stringify({jsonrpc:"2.0",id:i+1,method:"logsSubscribe",params:[{mentions:[pool]},{commitment:"finalized"}]})));}catch{ws.close();}});
 ws.addEventListener("message",e=>{if(stopped||socket!==ws||typeof e.data!=="string"||e.data.length>2000000)return;try{const m=JSON.parse(e.data);if(m.jsonrpc!=="2.0")return;if(pending.has(m.id)){if(!Number.isSafeInteger(m.result)||m.result<0||accepted.has(m.result)){ws.close();return;}pending.delete(m.id);accepted.add(m.result);if(!pending.size){clearTimeout(deadline);onState("subscribed");wake();}return;}if(m.method==="logsNotification"&&accepted.has(m.params?.subscription)&&Number.isSafeInteger(m.params?.result?.context?.slot)&&m.params?.result?.value?.err===null)wake();}catch{}});
 ws.addEventListener("error",()=>{if(socket===ws)ws.close();});ws.addEventListener("close",()=>{if(socket!==ws)return;clearTimeout(deadline);socket=null;onState("disconnected");if(!stopped)retry=setTimeout(connect,retryMs);});}
 connect();return {stop(){stopped=true;clearTimeout(retry);clearTimeout(deadline);socket?.close();}};
}
