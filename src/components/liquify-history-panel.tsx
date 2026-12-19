import {useState} from "react";
import {useCurrentUserState} from "@/lib/auth/use-current-user";
import {LiquifyReceiptDetail} from "@/components/liquify-receipt-detail";
import {listLiquifyExecutionHistory,recheckLiquifyExecutionHistory} from "@/lib/liquify-history-rpc";
import type {Receipt} from "@/lib/liquify-receipt-observer.server";

type HistoryRow=Awaited<ReturnType<typeof listLiquifyExecutionHistory>>["rows"][number];

function AccountReceipts(){
 const [rows,setRows]=useState<HistoryRow[]>([]);
 const [selection,setSelection]=useState<Receipt|null>(null);
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState<string|null>(null);
 const [opened,setOpened]=useState(false);
 async function list(){
  setNotice("");setRows([]);setSelection(null);setBusy("list");
  try{
   const result=await listLiquifyExecutionHistory({data:{}});
   if(!result.available){setNotice("Receipt history is not enabled here.");return;}
   setOpened(true);setRows(result.rows);
   if(!result.rows.length)setNotice("No Liquify submissions recorded for this account.");
  }catch{setNotice("Couldn’t load your receipts. Check your sign-in and try again.");}
  finally{setBusy(null);}
 }
 async function recheck(row:HistoryRow){
  setNotice("");setSelection(null);setBusy(row.requestId);
  try{
   const receipt=await recheckLiquifyExecutionHistory({data:{requestId:row.requestId}});
   if(receipt.signature!==row.signature){setNotice("Receipt signature changed. Refresh history. Do not repeat the order.");return;}
   setRows(previous=>previous.map(i=>i.requestId===row.requestId?{...i,recordedStatus:receipt.status}:i));
   setSelection(receipt);
  }catch{setNotice("Couldn’t verify this receipt on Solana. Do not repeat the order.");}
  finally{setBusy(null);}
 }
 return <div className="rounded-[22px] border border-white/10 bg-[#0c1523] p-4 sm:p-5" aria-busy={busy!==null}>
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div>
    <h2 className="text-lg font-semibold">Recent Liquify receipts</h2>
    <p className="mt-1 text-xs text-white/60">Recover a submission after a reload without signing or sending it again.</p>
   </div>
   <button type="button" disabled={busy!==null} onClick={()=>void list()}
    className="min-h-11 rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold disabled:opacity-50">
    {busy==="list"?"Loading…":opened?"Refresh history":"View my receipts"}
   </button>
  </div>
  {rows.length?<ul className="mt-3 grid gap-2">{rows.map(row=><li key={row.requestId} className="rounded-xl border border-white/15 p-3">
   <p className="text-xs font-semibold">Last recorded: {row.recordedStatus.toUpperCase()} <span className="font-normal text-white/60">· <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString()}</time></span></p>
   <p className="mt-1 break-all font-mono text-xs text-white/65">{row.signature}</p>
   <button type="button" disabled={busy!==null} onClick={()=>void recheck(row)} className="min-h-11 rounded text-xs font-semibold text-cyan-200 underline disabled:opacity-50">
    {busy===row.requestId?"Checking…":"Recheck on Solana"}
   </button>
  </li>)}</ul>:null}
  {notice?<p className="mt-2 text-xs text-amber-200" role="status">{notice}</p>:null}
  {selection?<LiquifyReceiptDetail receipt={selection}/>:null}
 </div>;
}

export function LiquifyHistoryPanel(){
 const {user,isPending}=useCurrentUserState();
 return !isPending&&user&&!user.isDevFallback?<AccountReceipts key={user.id}/>:null;
}

