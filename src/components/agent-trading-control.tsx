import {useCallback,useEffect,useMemo,useState} from "react";
import {listWorkers,patchWorker,type Worker} from "@/lib/agent-workspace";
import {runAgentMarketResearch,listAgentResearchReceipts} from "@/lib/agent-trading-research";
import {
 listTradingAgents,listTradingDecisions,saveTradingAgent,reviewTradingProposal,pauseAllTradingAgents
} from "@/lib/agent-trading-governance";
const SOL="So11111111111111111111111111111111111111112";
type Policy=Awaited<ReturnType<typeof listTradingAgents>>[number];
type Decision=Awaited<ReturnType<typeof listTradingDecisions>>[number];
type ResearchReceipt=Awaited<ReturnType<typeof listAgentResearchReceipts>>[number];
export function AgentTradingControl(){
 const [workers,setWorkers]=useState<Worker[]>([]);
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [decisions,setDecisions]=useState<Decision[]>([]);
 const [researchRows,setResearchRows]=useState<ResearchReceipt[]>([]);
 const [selected,setSelected]=useState("");
 const [mode,setMode]=useState<"observe"|"propose"|"paused">("observe");
 const [venue,setVenue]=useState<"jupiter"|"hyperliquid"|"ostium">("jupiter");
 const [mint,setMint]=useState(SOL);
 const [maxOrder,setMaxOrder]=useState("25");
 const [dailyCap,setDailyCap]=useState("100");
 const [quoteId,setQuoteId]=useState("");
 const [side,setSide]=useState<"buy"|"sell"|"long"|"short"|"close"|"reduce">("buy");
 const [notional,setNotional]=useState("10");
 const [impact,setImpact]=useState("25");
 const [slippage,setSlippage]=useState("50");
 const [leverage,setLeverage]=useState("1");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [ready,setReady]=useState(false);
 const refresh=useCallback(async()=>{
  const [p,d,r]=await Promise.all([listTradingAgents(),listTradingDecisions(),listAgentResearchReceipts()]);
  setPolicies(p);setDecisions(d);setResearchRows(r);setReady(true);
 },[]);
 useEffect(()=>{
  setWorkers(listWorkers());
  void refresh().catch(e=>{setError(e instanceof Error?e.message:"Risk ledger unavailable");});
 },[refresh]);
 const selectedWorker=workers.find(w=>w.id===selected);
 const policy=useMemo(()=>policies.find(p=>p.agent_id===selected),[policies,selected]);
 useEffect(()=>{
  if(!policy)return;
  setMode(policy.mode as "observe"|"propose"|"paused");
  setVenue(policy.allowed_venue as "jupiter"|"hyperliquid"|"ostium");
  setMint(policy.allowed_mint);
  setMaxOrder(String(policy.max_order_usd));setDailyCap(String(policy.max_daily_turnover_usd));
 },[policy]);
 async function save(){
  if(!selectedWorker)return;
  setBusy(true);setError("");setNotice("");
  try{
   const result=await saveTradingAgent({data:{
    agentId:selectedWorker.id,name:selectedWorker.name,mode,venue,mint,
    maxOrderUsd:Number(maxOrder),maxDailyTurnoverUsd:Number(dailyCap),
    expectedRevision:policy?.revision??0
   }});
   await refresh();
   setNotice("Saved revision "+result.revision+". Live execution remains disabled.");
  }catch(e){setError(e instanceof Error?e.message:"Could not save policy");}
  finally{setBusy(false);}
 }
 async function review(){
  if(!selectedWorker||!policy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const result=await reviewTradingProposal({data:{
    requestId:crypto.randomUUID(),agentId:selectedWorker.id,quoteId,side,
    notionalUsd:Number(notional),leverage:Number(leverage),
    priceImpactBps:Number(impact),slippageBps:Number(slippage)
   }});
   await refresh();
   setNotice("Recorded "+result.decision+": "+result.reason_code+". No order was signed or sent.");
  }catch(e){setError(e instanceof Error?e.message:"Risk review failed");}
  finally{setBusy(false);}
 }
 async function pauseAll(){
  setBusy(true);setError("");setNotice("");
  try{
   const result=await pauseAllTradingAgents();
   for(const worker of listWorkers()){
    if(policies.some(row=>row.agent_id===worker.id))patchWorker(worker.id,{status:"paused"});
   }
   setWorkers(listWorkers());
   await refresh();
   setNotice("Paused "+result.paused+" registered agent policies and matching local workspace workers. Other devices, resting orders and positions are not changed.");
  }catch(e){setError(e instanceof Error?e.message:"Pause operation failed");}
  finally{setBusy(false);}
 }
 async function research(){
  if(!selectedWorker||!policy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const result=await runAgentMarketResearch({data:{
    requestId:crypto.randomUUID(),agentId:selectedWorker.id,
    quoteId:quoteId||"research-"+crypto.randomUUID(),
    notionalUsd:Number(notional)
   }});
   await refresh();
   setNotice("Research receipt: "+result.status+". No trade was executed.");
  }catch(e){setError(e instanceof Error?e.message:"Market research failed");}
  finally{setBusy(false);}
 }
 const field="w-full min-w-0 rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-xs text-white";
 return <section aria-label="PARRALAX trading governance" className="mx-auto mb-5 max-w-[1400px] space-y-4 rounded-2xl border border-cyan-300/20 bg-[#101b29] p-4 text-white">
  <header className="flex flex-wrap items-start justify-between gap-3">
   <div>
    <p className="font-mono text-[10px] uppercase tracking-[.2em] text-cyan-300">Senda × PARRALAX / Trading Governance</p>
    <h2 className="mt-1 text-xl font-semibold">Registered agents, bounded research, recorded risk</h2>
    <p className="mt-1 max-w-2xl text-xs text-white/60">Authenticated policy storage and immutable risk decisions. Research agents propose; real wallets and separately audited program budgets control funds.</p>
   </div>
   <span className="rounded-full border border-amber-400/30 px-3 py-1 text-[11px] text-amber-200">Live agent execution disabled</span>
  </header>
  <div className="grid gap-3 md:grid-cols-3">
   <label className="text-xs text-white/60">Existing Senda agent
    <select aria-label="Existing Senda agent" className={field+" mt-1"} value={selected} onChange={e=>setSelected(e.target.value)}>
     <option value="">Choose an existing agent</option>
     {workers.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
    </select>
   </label>
   <label className="text-xs text-white/60">Agent permissions
    <select aria-label="Agent permissions" className={field+" mt-1"} value={mode} onChange={e=>setMode(e.target.value as typeof mode)}>
     <option value="observe">Observe only</option><option value="propose">Propose and request risk review</option>
     <option value="paused">Paused</option>
    </select>
   </label>
   <label className="text-xs text-white/60">Market venue
    <select aria-label="Market venue" className={field+" mt-1"} value={venue} onChange={e=>{
     const next=e.target.value as typeof venue;setVenue(next);
     setSide(next==="jupiter"?"buy":"long");setMint(next==="jupiter"?SOL:"BTC");
    }}>
     <option value="jupiter">Jupiter — spot research</option>
     <option value="hyperliquid">Hyperliquid — perps research</option>
     <option value="ostium">Ostium — perps research</option>
    </select>
   </label>
   <label className="text-xs text-white/60">Asset identity (Solana mint or perps market symbol)
    <input aria-label="Market mint" className={field+" mt-1"} value={mint} onChange={e=>setMint(e.target.value.trim())}/>
   </label>
   <label className="text-xs text-white/60">Maximum single order (USD)
    <input aria-label="Maximum single order" type="number" min="0.01" max="1000" step="0.01" className={field+" mt-1"} value={maxOrder} onChange={e=>setMaxOrder(e.target.value)}/>
   </label>
   <label className="text-xs text-white/60">Daily turnover limit (USD)
    <input aria-label="Daily turnover limit" type="number" min="0.01" max="10000" step="0.01" className={field+" mt-1"} value={dailyCap} onChange={e=>setDailyCap(e.target.value)}/>
   </label>
  </div>
  <div className="flex flex-wrap items-center gap-3">
   <button type="button" disabled={!selectedWorker||busy} onClick={save} className="rounded-xl bg-cyan-300 px-4 py-2 text-xs font-semibold text-black disabled:opacity-40">{busy?"Working…":"Save agent policy"}</button>
   <button type="button" disabled={busy} onClick={()=>{void refresh().catch(e=>setError(String(e)));}} className="rounded-xl border border-white/20 px-4 py-2 text-xs">Refresh ledger</button>
   <button type="button" disabled={busy||policies.length===0} onClick={pauseAll} className="rounded-xl border border-amber-300/40 px-4 py-2 text-xs text-amber-100 disabled:opacity-40">Pause registered proposals</button>
   {policy&&policy.mode!=="paused"&&venue==="jupiter"?<button type="button" disabled={busy} onClick={research} className="rounded-xl bg-violet-300 px-4 py-2 text-xs font-semibold text-black disabled:opacity-40">Run market researchers</button>:null}
   <span className="text-[11px] text-white/50">{ready?policies.length+" governed agents · "+decisions.length+" recent decisions":"Checking durable ledger…"}</span>
  </div>
  {!workers.length?<p className="text-xs text-amber-200">Create an agent in the workspace below first. This panel registers existing Senda agents, not fictional trading accounts.</p>:null}
  {policy&&mode==="propose"?<div className="space-y-3 border-t border-white/10 pt-4">
   <h3 className="text-sm font-semibold">Request independent pre-trade risk review</h3>
   <p className="text-[11px] text-white/55">Use a quote ID issued by an authenticated market-data service. PARRALAX must resolve independently verified market, policy and portfolio evidence. This form cannot provide its own trusted evidence.</p>
   <div className="grid gap-3 md:grid-cols-3">
    <label className="text-xs text-white/60">Trusted quote reference<input aria-label="Trusted quote reference" className={field+" mt-1"} value={quoteId} onChange={e=>setQuoteId(e.target.value.trim())} placeholder="Provider-issued quote ID"/></label>
    <label className="text-xs text-white/60">Side<select aria-label="Order side" className={field+" mt-1"} value={side} onChange={e=>setSide(e.target.value as typeof side)}>
     {(venue==="jupiter"?["buy","sell"]:["long","short","close","reduce"]).map(s=><option key={s} value={s}>{s}</option>)}
    </select></label>
    <label className="text-xs text-white/60">Notional USD<input aria-label="Notional USD" type="number" className={field+" mt-1"} value={notional} onChange={e=>setNotional(e.target.value)}/></label>
    <label className="text-xs text-white/60">Leverage<input aria-label="Leverage" type="number" className={field+" mt-1"} value={leverage} onChange={e=>setLeverage(e.target.value)}/></label>
    <label className="text-xs text-white/60">Expected impact (bps)<input aria-label="Price impact bps" type="number" className={field+" mt-1"} value={impact} onChange={e=>setImpact(e.target.value)}/></label>
    <label className="text-xs text-white/60">Maximum slippage (bps)<input aria-label="Slippage bps" type="number" className={field+" mt-1"} value={slippage} onChange={e=>setSlippage(e.target.value)}/></label>
   </div>
   <div className="flex flex-wrap gap-2">
    <button type="button" disabled={busy||!quoteId||!policy} onClick={review} className="rounded-xl border border-cyan-300/50 px-4 py-2 text-xs text-cyan-100 disabled:opacity-40">Record pre-trade risk decision</button>
    
   </div>
  </div>:null}
  {error?<p role="alert" className="rounded-xl bg-red-400/10 p-3 text-xs text-red-200">{error}</p>:null}
  {notice?<p role="status" className="rounded-xl bg-cyan-300/10 p-3 text-xs text-cyan-100">{notice}</p>:null}
  {researchRows.length>0?<div className="space-y-2 border-t border-white/10 pt-3">
   <h3 className="text-sm font-medium">Recent research evidence</h3>
   {researchRows.slice(0,5).map(row=>{
    const report=row.response as {receipts?:Array<{role:string;state:string;summary:string}>;reason?:string};
    return <div key={row.request_id} className="rounded-xl border border-white/10 p-3 text-xs">
     <div className="flex justify-between"><span className="font-mono text-white/70">{row.request_id.slice(0,20)}</span>
      <span className={row.status==="REVIEW"?"text-cyan-200":"text-amber-200"}>{row.status}</span></div>
     {Array.isArray(report?.receipts)?report.receipts.map(w=><p key={w.role} className="mt-1 text-white/60">{w.role}: {w.state} — {w.summary}</p>):<p className="mt-1 text-white/60">{report?.reason||"Evidence unavailable"}</p>}
    </div>;
   })}
  </div>:null}
  {decisions.length>0?<div className="space-y-2 border-t border-white/10 pt-3">
   <h3 className="text-sm font-medium">Recent decision receipts</h3>
   <div className="max-h-60 overflow-auto">
    {decisions.slice(0,12).map(d=><div key={d.request_id} className="grid grid-cols-2 gap-2 border-b border-white/10 py-2 text-xs md:grid-cols-4">
     <span className="font-mono text-white/70">{d.agent_id.slice(0,12)} · {d.side}</span>
     <span className={d.decision==="APPROVAL_REQUIRED"?"text-amber-100":"text-red-200"}>{d.decision}</span>
     <span className="text-white/60">{d.reason_code}</span>
     <span className="font-mono text-white/40">{d.quote_id.slice(0,28)}</span>
    </div>)}
   </div>
  </div>:null}
 </section>;
}
