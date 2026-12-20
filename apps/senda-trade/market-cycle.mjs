// Head and backfill have distinct health; cancellation never advances a failed page.
export async function runMarketCycle({markets,store,indexPage,rpc,health,signal,pageMs=45000,now=Date.now}){
 if(!Number.isSafeInteger(pageMs)||pageMs<1||pageMs>120000)throw Error("Invalid page budget");
 const bounded=()=>{const deadline=AbortSignal.any([signal,AbortSignal.timeout(pageMs)]);return async(method,params)=>{deadline.throwIfAborted();return rpc(method,params,deadline);};};
 for(const m of markets){
  if(signal.aborted)break;
  const id=m.pool+":"+m.mint,prior=health.get(id)||{},status={...prior};
  let head;
  try{head=await indexPage({store,rpc:bounded(),config:m,lane:"head"});status.ok=true;status.at=now();delete status.error;status.catchingUp=!!head.state.pending;}
  catch{if(signal.aborted)break;status.ok=false;status.at=now();status.error="Head page failed; checkpoint retained";health.set(id,status);continue;}
  health.set(id,{...status});
  if(signal.aborted||head.state.pending)continue;
  try{await indexPage({store,rpc:bounded(),config:m,lane:"history"});status.historyOk=true;status.historyAt=now();delete status.historyError;}
  catch{if(signal.aborted)break;status.historyOk=false;status.historyAt=now();status.historyError="History page failed; checkpoint retained";}
  health.set(id,{...status});
 }
}
