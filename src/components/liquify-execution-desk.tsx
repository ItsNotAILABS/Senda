import {useEffect,useState} from "react";
import {Buffer} from "buffer";
import {VersionedTransaction} from "@solana/web3.js";
import {connectPhantom,requirePhantom} from "@/lib/phantom";
import {getLiquifyExecutionAvailability,prepareLiquifyExecution,executeLiquifyExecution,getLiquifyExecutionReceipt} from "@/lib/liquify-execution";

type Draft=Awaited<ReturnType<typeof prepareLiquifyExecution>>;
type Receipt=Awaited<ReturnType<typeof getLiquifyExecutionReceipt>>;

export function LiquifyExecutionDesk({inputMint,outputMint,amount}:{
 inputMint:string;outputMint:string;amount:string
}){
 const [enabled,setEnabled]=useState(false);
 const [checking,setChecking]=useState(true);
 const [busy,setBusy]=useState(false);
 const [minOut,setMinOut]=useState("");
 const [slippage,setSlippage]=useState(50);
 const [draft,setDraft]=useState<Draft|null>(null);
 const [receipt,setReceipt]=useState<Receipt|null>(null);
 const [message,setMessage]=useState("");
 useEffect(()=>{
  let alive=true;
  getLiquifyExecutionAvailability().then(v=>{
   if(alive){setEnabled(v.available);setChecking(false)}
  }).catch(()=>{
   if(alive){setEnabled(false);setChecking(false)}
  });
  return ()=>{alive=false};
 },[]);
 useEffect(()=>{setDraft(null);setReceipt(null)},[inputMint,outputMint,amount]);
 async function prepare(){
  setBusy(true);setMessage("");setDraft(null);setReceipt(null);
  try{
   const owner=await connectPhantom();
   const response=await prepareLiquifyExecution({data:{
    owner,inputMint,outputMint,amount,slippageBps:slippage,
    ...(minOut?{minimumOut:minOut}:{})
   }});
   setDraft(response);
  }catch(error){
   setMessage(error instanceof Error?error.message:"Could not obtain an executable order");
  }finally{setBusy(false)}
 }
 async function signAndExecute(){
  if(!draft)return;
  setBusy(true);setMessage("");
  try{
   if(Date.now()>=draft.expiresAt)throw Error("Order expired. Request a new order; do not sign an old quote.");
   const provider=await requirePhantom();
   if(provider.publicKey?.toString()!==draft.owner)
    throw Error("Connected signing wallet changed. Nothing was submitted.");
   const unsigned=VersionedTransaction.deserialize(Buffer.from(draft.transaction,"base64"));
   const signed=await provider.signTransaction(unsigned);
   const wire=Buffer.from(signed.serialize()).toString("base64");
   const row=await executeLiquifyExecution({data:{ticket:draft.ticket,signedTransaction:wire}});
   setReceipt(row);
   setMessage(row.status==="pending"?"Submission may be pending. Check the chain; never repeat this trade blindly.":"Chain status verified.");
  }catch(error){
   setMessage((error instanceof Error?error.message:"Signature or submission uncertain")+
    " If the wallet signed, check chain status before attempting another transaction.");
  }finally{setBusy(false)}
 }
 async function recover(){
  if(!draft)return;
  setBusy(true);setMessage("");
  try{
   const row=await getLiquifyExecutionReceipt({data:{ticket:draft.ticket}});
   setReceipt(row);
  }catch(error){setMessage(error instanceof Error?error.message:"Receipt not found; do not resend blindly.");}
  finally{setBusy(false)}
 }
 return <section className="my-4 rounded-2xl border border-cyan-300/20 bg-[#09141e] p-4 text-white">
   <p className="font-mono text-[11px] uppercase tracking-widest text-cyan-300">Liquify / Jupiter V2 execution</p>
   <h3 className="mt-1 text-lg font-semibold">Fresh quote → wallet signature → chain receipt</h3>
   <p className="mt-2 text-xs text-white/60">Distinct from Liquify research. Every order requires your wallet signature. Provider acceptance does not prove a fill.</p>
   {checking?<p className="mt-3 text-xs text-white/50">Checking execution configuration…</p>:
     !enabled?<p className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-200">Execution is gated until provider, database, and signing checks are certified. Research comparisons still work.</p>:null}
   <div className="mt-4 grid gap-3 sm:grid-cols-2">
    <label className="text-xs text-white/65">Maximum slippage (bps)
     <input aria-label="Maximum slippage (bps)" type="number" min={1} max={100} value={slippage}
      onChange={e=>{setSlippage(Number(e.target.value));setDraft(null)}} disabled={busy||!enabled}
      className="mt-1 w-full rounded-lg border border-white/20 bg-black/30 p-2 text-white"/></label>
    <label className="text-xs text-white/65">Minimum output (integer raw units, optional)
     <input aria-label="Minimum raw output" inputMode="numeric" value={minOut}
      onChange={e=>{setMinOut(e.target.value);setDraft(null)}} disabled={busy||!enabled}
      className="mt-1 w-full rounded-lg border border-white/20 bg-black/30 p-2 text-white"/></label>
   </div>
   <p className="mt-3 break-all text-[11px] text-white/45">Pair: {inputMint} → {outputMint} · input: {amount} raw units</p>
   <button type="button" onClick={()=>void prepare()} disabled={busy||!enabled||checking}
     className="mt-3 rounded-xl bg-cyan-300 px-4 py-2 text-sm font-semibold text-[#06131b] disabled:opacity-40">
     {busy?"Processing…":"Get a fresh executable order"}
   </button>
   {draft?<div className="mt-4 space-y-3 rounded-xl border border-white/15 p-3">
     <p className="text-sm font-semibold text-cyan-200">Review the Jupiter order before signing</p>
     <p className="break-all font-mono text-xs">Router: {draft.router} · Quoted raw output: {draft.quotedOutputRaw} · Fee: {draft.feeBps} bps</p>
     <p className="text-xs text-white/60">Order expires {new Date(draft.expiresAt).toLocaleTimeString()}. The wallet must approve the exact transaction. No automatic trades.</p>
     <div className="flex flex-wrap gap-2">
       <button type="button" disabled={busy||Date.now()>=draft.expiresAt} onClick={()=>void signAndExecute()}
        className="rounded-xl bg-cyan-300 px-4 py-2 text-sm font-bold text-[#06131b] disabled:opacity-40">Review in wallet and sign</button>
       <button type="button" disabled={busy} onClick={()=>void recover()}
        className="rounded-xl border border-white/25 px-4 py-2 text-sm disabled:opacity-40">Check chain receipt</button>
     </div>
   </div>:null}
   {receipt?<div className="mt-4 rounded-xl border border-white/15 p-3 text-xs">
      <p className="font-semibold">Solana {receipt.network} · {receipt.status.toUpperCase()}</p>
      <p className="mt-1 break-all font-mono">{receipt.signature}</p>
      <p className="mt-1 text-white/60">Slot {receipt.slot??"pending"} · Provider: {receipt.providerState} · Quote {receipt.quotedOutputRaw} raw output (indicative)</p>
      <p className="mt-2 text-white/65">Wallet output minimum: {receipt.minimumOutputRaw??"not specified"} raw units</p>
      {receipt.settlement.state!=="unavailable"?<p className={receipt.settlement.state==="below-minimum"?"mt-2 text-amber-200":"mt-2 text-cyan-200"}>
        Observed net SPL tokens: {receipt.settlement.inputSpentRaw??"unknown"} spent · {receipt.settlement.outputReceivedRaw??"unknown"} received · {receipt.settlement.state}
      </p>:<p className="mt-2 text-amber-200">Exact token settlement not yet independently verified. {receipt.settlement.reason}</p>}
      <p className="mt-2 text-amber-200">{receipt.warning}</p>
      <a href={receipt.explorer} target="_blank" rel="noreferrer" className="mt-2 inline-block underline text-cyan-200">View transaction on Solscan</a>
    </div>:null}
   {message?<p role="status" className="mt-3 text-xs text-amber-200">{message}</p>:null}
 </section>
}
