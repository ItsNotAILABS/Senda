import {useEffect,useState} from "react";
import {getMoneyCorridors,type MoneyCorridor} from "@/lib/money-corridors";
import {ArrowRightLeft,ShieldCheck,Landmark,Globe2} from "lucide-react";
const choices=[{code:"MX",label:"Mexico"},{code:"BR",label:"Brazil"},
 {code:"CO",label:"Colombia"},{code:"AR",label:"Argentina"},{code:"US",label:"United States"}] as const;
export function MoneyCorridorView(){
 const [to,setTo]=useState<(typeof choices)[number]["code"]>("MX");
 const [routes,setRoutes]=useState<MoneyCorridor[]>([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  let cancelled=false;setBusy(true);setError("");
  void getMoneyCorridors({data:{from:"US",to}}).then(data=>{
   if(!cancelled)setRoutes(data);
  }).catch(e=>{if(!cancelled){setRoutes([]);setError(e instanceof Error?e.message:"Corridors unavailable");}})
   .finally(()=>{if(!cancelled)setBusy(false);});
  return()=>{cancelled=true;};
 },[to]);
 return <section aria-label="International money movement" className="space-y-4 rounded-[24px] border border-cyan-300/15 bg-[#101927] p-5 text-white sm:p-6">
  <header className="flex items-start gap-3">
   <div className="rounded-xl bg-cyan-300/10 p-3 text-cyan-200"><Globe2 className="size-5"/></div>
   <div className="flex-1">
    <p className="font-mono text-[10px] tracking-[.18em] text-cyan-300">SENDA MONEY / GLOBAL RAILS</p>
    <h2 className="mt-1 text-xl font-semibold">Move money beyond a wallet</h2>
    <p className="mt-1 text-xs leading-relaxed text-white/55">
     Explore licensed bank-payout corridors while keeping crypto transfer and bank settlement distinct.
     Senda currently connects wallet-native USDC sending; external cash-out requires a qualified provider.
    </p>
   </div>
  </header>
  <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
   <div className="rounded-xl border border-white/10 bg-black/20 p-3">
    <p className="text-[10px] text-white/45">From</p><p className="mt-1 text-sm font-semibold">United States · USD</p>
   </div>
   <ArrowRightLeft className="mx-auto size-4 text-cyan-300/70"/>
   <label className="text-[10px] text-white/55">Send to
    <select aria-label="International payment destination" className="mt-1 min-h-12 w-full rounded-xl border border-white/15 bg-[#182332] px-3 text-sm text-white"
      value={to} onChange={e=>setTo(e.target.value as typeof to)}>
     {choices.map(item=><option key={item.code} value={item.code}>{item.label}</option>)}
    </select>
   </label>
  </div>
  {busy?<p className="text-xs text-white/50">Checking available partner rails…</p>:null}
  {error?<p role="alert" className="text-xs text-amber-200">{error}</p>:null}
  {!busy&&!error&&routes.length===0?<p className="text-xs text-white/50">No eligible corridor is listed for this destination.</p>:null}
  <div className="grid gap-3 sm:grid-cols-2">
   {routes.map(route=><article key={route.id} className="rounded-xl border border-white/10 bg-[#0b1420] p-4">
    <div className="flex items-center justify-between gap-2">
     <span className="flex items-center gap-2 text-xs font-semibold"><Landmark className="size-4 text-cyan-200"/>{route.rail.toUpperCase().replaceAll("-"," ")}</span>
     <span className="rounded-full border border-amber-200/25 px-2 py-1 text-[10px] text-amber-200">Partner not connected</span>
    </div>
    <p className="mt-2 text-xs text-white/60">{route.input} → {route.output} · {route.class.replaceAll("-"," ")}</p>
    <p className="mt-1 text-[11px] text-white/40">{route.provider.replaceAll("-"," ")} · {route.note}</p>
    <p className="mt-3 flex items-start gap-2 text-[11px] text-white/50"><ShieldCheck className="mt-0.5 size-3.5 shrink-0"/>
     Screening, real executable quote, recipient consent and confirmed payout receipt required.
    </p>
   </article>)}
  </div>
  <p className="text-[11px] leading-relaxed text-white/45">Rates quoted elsewhere in Senda are planning or market observations, not an offer to transfer. Banking rails can involve a licensed money transmitter, local banking partner, FX execution and custody of funds after wallet deposit. Do not send funds to an unverified provider address.</p>
 </section>;
}
