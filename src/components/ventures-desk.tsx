import {useState,useEffect} from "react";
import {inspectVenture,inspectVentureProof} from "@/lib/senda-ventures.functions";
import {connectPhantom} from "@/lib/phantom";
import {inspectDevnetMint,launchVentureTest,readVentureJournal,reconcileVenture,type MintJournal} from "@/lib/senda-ventures-devnet";
import type {VentureProof} from "@/lib/senda-venture-claim.mjs";
import type {RepositorySnapshot} from "@/lib/senda-ventures-discovery.mjs";
const field="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2.5 text-sm text-white";
const button="rounded-lg bg-[#caff49] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-40";
const panel="rounded-2xl border border-white/10 bg-[#12141a] p-4 space-y-3";
const err=(e:unknown)=>e instanceof Error?e.message:"Request failed";
export function VenturesDesk(){
 const [repo,setRepo]=useState(""),[snapshot,setSnapshot]=useState<RepositorySnapshot|null>(null);
 const [proof,setProof]=useState<VentureProof|null>(null);
 const [address,setAddress]=useState(""),[mint,setMint]=useState<Awaited<ReturnType<typeof inspectDevnetMint>>|null>(null);
 const [owner,setOwner]=useState(""),[supply,setSupply]=useState("1000000"),[consent,setConsent]=useState("");
 const [journal,setJournal]=useState<MintJournal|null>(null),[receipt,setReceipt]=useState<Awaited<ReturnType<typeof reconcileVenture>>|null>(null);
 const [busy,setBusy]=useState(false),[note,setNote]=useState("");
 useEffect(()=>{try{setJournal(readVentureJournal());}catch(e){setNote(err(e));}},[]);
 async function run(work:()=>Promise<void>){setBusy(true);setNote("");try{await work();}catch(e){setNote(err(e));}finally{try{setJournal(readVentureJournal());}catch(e){setNote(err(e));}setBusy(false);}}
 return <section className="space-y-4 px-3 pb-5">
  <header className="rounded-2xl border border-[#caff49]/25 bg-[#101710] p-5">
   <p className="text-xs uppercase tracking-[0.22em] text-[#caff49]">SENDA / VENTURES</p>
   <h1 className="mt-2 text-3xl font-semibold text-white">Software markets.</h1>
   <p className="mt-2 max-w-xl text-sm text-white/65">Discover public repositories, inspect source provenance and rehearse token issuance. No official SENDA mint or trading market is active.</p>
  </header>
  <div className="grid gap-4 lg:grid-cols-2">
   <form className={panel} onSubmit={e=>{e.preventDefault();void run(async()=>{setSnapshot(null);setProof(null);const r=await inspectVenture({data:{repository:repo}});if(r.state!=="ready")throw Error(r.message);setSnapshot(r.snapshot);});}}>
    <h2 className="font-semibold">Repository explorer</h2>
    <label className="block text-xs text-white/60">Public GitHub owner/repo<input className={field} value={repo} onChange={e=>setRepo(e.target.value)} placeholder="owner/project" maxLength={140} required/></label>
    <button className={button} disabled={busy}>Inspect repository</button>
    {snapshot&&<div className="space-y-2 rounded-xl border border-white/10 p-3 text-sm">
     <a className="font-semibold text-[#caff49]" href={snapshot.url} target="_blank" rel="noreferrer">{snapshot.repository}</a>
     <p>Repository ID: {snapshot.repositoryId}</p><p className="break-all">Commit: {snapshot.commit}</p>
     <a href={snapshot.url+"/commit/"+snapshot.commit} target="_blank" rel="noreferrer" className="underline">View exact source</a>
     <p className="text-xs text-white/60">Observed {snapshot.observedAt} · Not listed or tradable</p>
     <button type="button" className={button} disabled={busy} onClick={()=>void run(async()=>{setProof(null);const result=await inspectVentureProof({data:{repository:snapshot.repository}});if(result.state!=="ready")throw Error(result.message);setProof(result.proof);})}>Verify repository write proof</button>
     {proof&&<div className="space-y-1 break-all text-xs"><p className="text-[#caff49]">Signed repository write proof verified</p><p>Wallet: {proof.wallet}</p><p>Proof commit: {proof.proofCommit}</p><p>Terms digest: {proof.termsHash}</p><p>Expires: {new Date(proof.expiresAt).toISOString()}</p><p className="text-amber-300">Admin authority and public issuance not established.</p></div>}
    </div>}
   </form>
   <form className={panel} onSubmit={e=>{e.preventDefault();void run(async()=>{setMint(null);setMint(await inspectDevnetMint(address));});}}>
    <h2 className="font-semibold">Devnet token inspector</h2>
    <label className="block text-xs text-white/60">SPL mint address<input className={field} value={address} onChange={e=>setAddress(e.target.value)} maxLength={44} required/></label>
    <button className={button} disabled={busy}>Read finalized mint</button>
    {mint&&<div className="space-y-2 text-sm break-all"><p>Raw supply: {mint.supply}</p><p>Decimals: {mint.decimals}</p><p>Mint authority: {mint.mintAuthority??"Revoked"}</p><p>Freeze authority: {mint.freezeAuthority??"None"}</p><a href={"https://explorer.solana.com/address/"+mint.mint+"?cluster=devnet"} target="_blank" rel="noreferrer" className="text-[#caff49]">View on Solana Explorer</a></div>}
   </form>
   <div className={panel+" lg:col-span-2"}>
    <h2 className="font-semibold">Issuance rehearsal <span className="ml-2 text-xs text-amber-300">DEVNET ONLY</span></h2>
    <p className="text-sm text-white/60">Creates an unnamed test SPL token using your dedicated devnet wallet. All units go to that wallet; mint authority is revoked atomically. No real SENDA token, mainnet sale or liquidity.</p>
    <button className={button} disabled={busy||!!journal} onClick={()=>void run(async()=>setOwner(await connectPhantom()))}>Connect test wallet</button>
    {owner&&<p className="break-all text-xs text-white/70">{owner}</p>}
    {!journal&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{setReceipt(null);setJournal(await launchVentureTest(supply,owner,consent));});}}>
      <label className="block text-xs text-white/60">Whole test units<input className={field} value={supply} onChange={e=>setSupply(e.target.value)} inputMode="numeric" required/></label>
      <label className="block text-xs text-white/60">Type DEVNET ONLY to authorize test SOL rent and transaction fees<input className={field} value={consent} onChange={e=>setConsent(e.target.value)} required/></label>
      <button className={button} disabled={busy||!owner||consent!=="DEVNET ONLY"}>Sign and submit devnet mint</button>
    </form>}
    {journal&&<div className="space-y-3 break-all text-sm"><p>Saved mint intent: {journal.mint}</p><a className="text-[#caff49]" href={"https://explorer.solana.com/tx/"+journal.signature+"?cluster=devnet"} target="_blank" rel="noreferrer">Inspect transaction</a>
     <div><button className={button} disabled={busy} onClick={()=>void run(async()=>setReceipt(await reconcileVenture(journal)))}>Reconcile finalized receipt</button></div>
     {receipt&&<p role="status">{receipt.state}{receipt.state==="DEVNET"?" · Finalized slot "+receipt.slot:" · No confirmed mint claimed"}</p>}
     <p className="text-xs text-white/60">One intent per browser. Never clear a pending journal before independently checking its signature.</p>
    </div>}
   </div>
  </div>
  {busy&&<p role="status" className="text-sm text-white/60">Request in progress…</p>}
  {note&&<p role="alert" className="rounded-lg border border-amber-400/30 p-3 text-sm text-amber-200">{note}</p>}
 </section>
}
