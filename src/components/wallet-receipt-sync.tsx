import {useEffect,useRef,useState} from "react";
import {CheckCircle2,LockKeyhole,Link2,RefreshCw,ShieldAlert} from "lucide-react";
import {connectPhantom,phantomProvider} from "@/lib/phantom";
import {useWalletCtx} from "@/lib/wallet-context";
import {getWalletActivity} from "@/lib/wallet-activity";
import {requestWalletOwnership,verifyWalletOwnership,myVerifiedWallets,myOwnedReceipts} from "@/lib/wallet-ownership.server";

const short=(s:string)=>s.slice(0,6)+"…"+s.slice(-5);
function hex(bytes:Uint8Array){return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");}
/**
 * Opt-in account-bound public-chain receipt history.
 * Signing the challenge does not sign a transaction or grant Senda custody.
 */
export function WalletReceiptSync(){
 const wallet=useWalletCtx();
 const localOwner=wallet.w.links.find(x=>x.kind==="phantom"||x.kind==="solana")?.address??"";
 const [selectedWallet,setSelectedWallet]=useState("");
 const owner=selectedWallet||localOwner;
 const currentOwner=useRef(owner);
 currentOwner.current=owner;
 const [available,setAvailable]=useState(false);
 const [linked,setLinked]=useState<string[]>([]);
 const [receiptPage,setReceiptPage]=useState<{wallet:string;rows:Array<{signature:string;status:string;slot:string;
   delta_usdc_raw:string|null}>}|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{if(localOwner)setSelectedWallet(localOwner);},[localOwner]);
 useEffect(()=>{setReceiptPage(null);setError("");setNotice("");},[owner]);
 useEffect(()=>{
  let active=true;
  void myVerifiedWallets({data:{}}).then(result=>{
   if(active){
    setAvailable(result.enabled);
    const wallets=result.wallets.map(x=>x.wallet_address);
    setLinked(wallets);
    if(!localOwner&&wallets.length)setSelectedWallet(current=>current||wallets[0]);
   }
  }).catch(()=>{if(active)setAvailable(false)});
  return()=>{active=false};
 },[]);
 async function sync(){
  if(!owner||busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   let verified=linked.includes(owner);
   if(!verified){
    const live=await connectPhantom();
    if(live!==owner)throw Error("Connected Phantom wallet differs from the selected Senda wallet.");
    const provider=phantomProvider() as (ReturnType<typeof phantomProvider>&{
     signMessage?:(bytes:Uint8Array,display?:string)=>Promise<{signature:Uint8Array;publicKey?:{toString():string}}>
    });
    if(!provider?.signMessage)throw Error("Open Senda in Phantom's in-app browser to sign the ownership challenge.");
    const challenge=await requestWalletOwnership({data:{wallet:owner}});
    // No signed transaction is constructed; the exact server-issued text is signed as UTF-8.
    const result=await provider.signMessage(new TextEncoder().encode(challenge.message),"utf8");
    if(result.publicKey && result.publicKey.toString()!==owner)
     throw Error("Wallet changed during signature request.");
    const signatureHex=hex(result.signature);
    const confirmation=await verifyWalletOwnership({data:{
     challengeId:challenge.challengeId,signatureHex
    }});
    if(!confirmation.linked||confirmation.wallet!==owner||confirmation.spendingAuthorized!==false)
     throw Error("Wallet ownership verification did not complete.");
    setLinked(previous=>[...new Set([...previous,owner])]);
    verified=true;
   }
   if(!verified)throw Error("Wallet not verified.");
   // This RPC read also populates Senda's existing verified-chain receipt index.
   // A failed RPC never clears independently persisted receipts or invents a transfer.
   let fresh=true;
   try{await getWalletActivity({data:{owner,limit:20}});}
   catch{fresh=false;}
   const history=await myOwnedReceipts({data:{wallet:owner,limit:20}});
   if(currentOwner.current!==owner)throw Error("WALLET_CHANGED_DURING_SYNC");
   setReceiptPage({wallet:owner,rows:history.rows.map(row=>({
    signature:row.signature,status:row.status,slot:row.slot,delta_usdc_raw:row.delta_usdc_raw
   }))});
   setNotice(fresh?
    "Wallet verified. Public chain activity refreshed and indexed receipts loaded.":
    "Wallet verified. Saved public-chain receipts loaded; live RPC refresh was unavailable.");
  }catch(e){if(currentOwner.current===owner)setError(e instanceof Error?e.message:"Unable to verify wallet receipt sync.");}
  finally{setBusy(false);}
 }
 if(!available)return null;
 return <section className="rounded-[22px] border border-cyan-300/15 bg-[#10131c] p-5 space-y-3">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div>
    <p className="text-[10px] font-mono tracking-[.16em] text-cyan-300">SENDA / ACCOUNT-BOUND RECEIPTS</p>
    <h3 className="mt-1 text-lg font-semibold">Your receipts, across devices</h3>
    <p className="mt-1 text-xs leading-5 text-white/55">Sign one message proving wallet ownership. No funds move and no spending permissions are granted. Only confirmed public-chain activity is synchronized; private local recovery notes stay on this device.</p>
   </div>
   {owner&&linked.includes(owner)?<span className="inline-flex items-center gap-1.5 text-xs text-emerald-300"><CheckCircle2 className="size-4"/>Wallet verified</span>:
    <span className="inline-flex items-center gap-1.5 text-xs text-white/55"><LockKeyhole className="size-4"/>Verification required</span>}
  </div>
  {linked.length?<div className="flex flex-wrap gap-2" aria-label="Verified wallets">
   {linked.map(address=><button key={address} type="button" onClick={()=>setSelectedWallet(address)}
    disabled={busy} aria-pressed={owner===address}
    className={"min-h-9 rounded-full border px-3 font-mono text-[11px] "+
     (owner===address?"border-cyan-300/40 text-cyan-200":"border-white/15 text-white/55")}>
    {short(address)}
   </button>)}
  </div>:null}
  {localOwner&&localOwner!==owner?<button type="button" onClick={()=>setSelectedWallet(localOwner)}
   className="text-xs text-cyan-200 underline">Use connected wallet {short(localOwner)}</button>:null}
  <button type="button" onClick={()=>void sync()} disabled={!owner||busy}
   className="inline-flex min-h-11 items-center gap-2 rounded-full bg-cyan-300 px-4 text-xs font-semibold text-[#061521] disabled:opacity-40">
   {busy?<RefreshCw className="size-4 animate-spin"/>:<Link2 className="size-4"/>}
   {busy?"Verifying…":linked.includes(owner)?"Refresh saved receipts":"Verify wallet and sync receipts"}
  </button>
  {error?<p role="alert" className="flex items-start gap-2 text-xs text-amber-200"><ShieldAlert className="size-4 shrink-0"/>{error}</p>:null}
  {notice?<p role="status" className="text-xs text-emerald-200">{notice}</p>:null}
  {receiptPage?.wallet===owner&&receiptPage.rows.length?<div className="space-y-2 border-t border-white/10 pt-3">
   <p className="text-xs font-semibold text-white/70">Account-verified public receipts</p>
   {receiptPage.rows.map(x=><a key={x.signature} className="flex items-center justify-between gap-2 text-xs text-white/60 hover:text-cyan-200" href={"https://solscan.io/tx/"+x.signature} target="_blank" rel="noopener noreferrer">
     <span>{short(x.signature)} · {x.status} · slot {x.slot}</span>
     <span>{x.delta_usdc_raw===null?"USDC amount unavailable":"Chain-observed USDC movement"}</span>
   </a>)}
  </div>:null}
  <p className="text-[10px] leading-4 text-white/35">Ownership linking is separate from the existing local recovery journal, balances, trades, and fiat settlement. An indexed signature is not proof that a bank payout occurred.</p>
 </section>;
}
