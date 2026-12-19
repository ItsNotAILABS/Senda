import {useMemo,useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowRight,Globe2,Search,ShieldCheck,ExternalLink} from "lucide-react";
import {CyberDexDesk} from "@/components/cyber-dex-desk";
import {CorridorCard} from "@/components/corridor-card";
import {LiquifyHistoryPanel} from "@/components/liquify-history-panel";
import {LiquifyCurve} from "@/components/liquify-curve";
import {LIQUIFY_MARKETS,LIQUIFY_RAILS,LIQUIFY_PRODUCTS,listMarkets,railsForMarket,classifyPath} from "@/lib/liquify-global.mjs";

const statusStyles={"code-present":"border-cyan-300/30 bg-cyan-300/10 text-cyan-200",candidate:"border-amber-300/20 bg-amber-300/10 text-amber-200","not-connected":"border-white/10 bg-white/5 text-white/50"};
export function LiquifyGlobalDesk(){
 const [search,setSearch]=useState("");
 const [region,setRegion]=useState("all");
 const [selected,setSelected]=useState("mx");
 const [asset,setAsset]=useState("USDC");
 const [rail,setRail]=useState("solana-pay");
 const markets=useMemo(()=>listMarkets({query:search,region}),[search,region]);
 const market=LIQUIFY_MARKETS.find(x=>x.id===selected)!;
 const rails=railsForMarket(selected);
 const current=classifyPath({marketId:selected,railId:rail,asset});
 const regions=[...new Set(LIQUIFY_MARKETS.map(x=>x.region))];
 const choose=(id:string)=>{const next=LIQUIFY_MARKETS.find(x=>x.id===id);if(!next)return;setSelected(id);setAsset(next.assets[0]);setRail(next.rails[0]);};
 return <div className="mx-auto max-w-[1510px] space-y-5 px-4 py-6 pb-28 text-white sm:px-6">
  <LiquifyCurve />
  <section className="overflow-hidden rounded-[28px] border border-cyan-300/15 bg-[radial-gradient(circle_at_82%_0%,#174c59_0%,#101c2a_38%,#080b14_90%)] p-5 sm:p-8">
   <p className="font-mono text-[11px] tracking-[.22em] text-cyan-300">SENDA / FOURTH CORE PRODUCT</p>
   <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">Liquify <span className="text-cyan-300">Global</span></h1>
   <p className="mt-3 max-w-3xl text-sm leading-relaxed text-white/60">Find where token liquidity and money movement actually work. Compare regional market priorities, on-chain payment paths, real routing infrastructure and pending fiat partnerships. Your wallet stays the account.</p>
   <div className="mt-6 grid gap-2 md:grid-cols-4">{LIQUIFY_PRODUCTS.map(x=><Link key={x.id} to={x.path as "/invest"} className={`rounded-xl border p-3 transition hover:border-cyan-300/50 ${x.id==="liquify"?"border-cyan-300/35 bg-cyan-300/10":"border-white/10 bg-white/[.03]"}`}><p className="text-sm font-semibold">{x.name}</p><p className="mt-1 text-[11px] text-white/45">{x.promise}</p></Link>)}</div>
  </section>
  <LiquifyHistoryPanel />
  <CorridorCard />
  <CyberDexDesk />
  <section className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,.9fr)]">
   <div className="rounded-[22px] border border-white/10 bg-[#0c1523] p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-mono text-[11px] text-cyan-300">INTERNATIONAL DISCOVERY</p><h2 className="mt-1 text-xl font-semibold">{LIQUIFY_MARKETS.length} researched market groups</h2></div><Globe2 className="size-6 text-cyan-300"/></div>
    <div className="mt-4 flex flex-wrap gap-2"><label className="relative min-w-[180px] flex-1"><Search className="absolute left-3 top-3 size-4 text-white/40"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search currency, region or asset" className="min-h-10 w-full rounded-xl border border-white/15 bg-black/25 pl-10 pr-3 text-xs outline-none focus:border-cyan-300/50"/></label><select aria-label="Region" value={region} onChange={e=>setRegion(e.target.value)} className="min-h-10 max-w-full rounded-xl border border-white/15 bg-[#152438] px-2 text-xs"><option value="all">All regions</option>{regions.map(x=><option key={x} value={x}>{x}</option>)}</select></div>
    <div className="mt-3 grid max-h-[540px] gap-2 overflow-y-auto sm:grid-cols-2">{markets.map(x=><button key={x.id} type="button" onClick={()=>choose(x.id)} className={`min-h-[126px] rounded-xl border p-3 text-left transition ${selected===x.id?"border-cyan-300/50 bg-cyan-300/10":"border-white/10 bg-white/[.02] hover:border-white/25"}`}><span className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">{x.name}</span><span className="font-mono text-[11px] text-cyan-200">{x.currency}</span></span><span className="mt-2 block text-[11px] leading-relaxed text-white/50">{x.focus}</span><span className="mt-3 block font-mono text-[10px] text-white/40">{x.assets.join(" · ")}</span></button>)}{markets.length===0?<p className="py-8 text-xs text-white/40">No researched markets match your search.</p>:null}</div>
   </div>
   <div className="space-y-4">
    <section className="rounded-[22px] border border-white/10 bg-[#0c1523] p-4 sm:p-5"><p className="font-mono text-[11px] text-cyan-300">SELECTED MARKET · {market.currency}</p><h2 className="mt-2 text-2xl font-semibold">{market.name}</h2><p className="mt-2 text-sm text-white/55">{market.focus}</p><p className="mt-3 rounded-xl border border-amber-300/15 bg-amber-300/[.05] p-3 text-xs leading-relaxed text-amber-100/75">{market.note}</p><h3 className="mt-5 text-sm font-semibold">Explore an available path</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs text-white/50">Asset<select value={asset} onChange={e=>setAsset(e.target.value)} className="mt-1 min-h-10 w-full rounded-xl border border-white/10 bg-[#162337] px-3">{market.assets.map(x=><option key={x} value={x}>{x}</option>)}</select></label><label className="text-xs text-white/50">Rail<select value={rail} onChange={e=>setRail(e.target.value)} className="mt-1 min-h-10 w-full rounded-xl border border-white/10 bg-[#162337] px-3">{rails.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></div><div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3"><span className={`inline-block rounded-full border px-2 py-1 text-[10px] uppercase ${current.eligible?"border-cyan-300/25 text-cyan-300":"border-amber-300/25 text-amber-300"}`}>{current.eligible?"Code present — live route unverified":"Research / not connected"}</span><p className="mt-2 text-xs leading-relaxed text-white/55">{current.reason}</p></div><div className="mt-4 flex flex-wrap gap-2"><Link to="/invest/routes" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-cyan-300 px-4 text-xs font-bold text-[#07131c]">Inspect Solana routes<ArrowRight className="size-4"/></Link><Link to="/payments/usdc" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs">Send USDC</Link><Link to="/payments" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs">Send & request</Link><Link to="/cards/chain" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs">Pay on chain</Link><Link to="/wallet" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs">Convert</Link></div></section>
    <section className="rounded-[22px] border border-cyan-300/15 bg-[#0a1724] p-4"><p className="flex items-center gap-2 text-xs font-semibold text-cyan-200"><ShieldCheck className="size-4"/>Wallet-native, not a bank</p><p className="mt-2 text-xs leading-relaxed text-white/55">Crypto can move between compatible wallets; cash-to-bank, merchant card clearing, local e-wallet payouts, and guaranteed liquidity require real provider integrations and eligibility checks. No funds move from this research board.</p></section>
   </div>
  </section>
  <section className="rounded-[22px] border border-white/10 bg-[#0b1320] p-4 sm:p-5"><h2 className="text-xl font-semibold">Routing & payout integration register</h2><p className="mt-2 text-xs leading-relaxed text-white/50">Provider status means code exists or research is pending. It is not an assertion of API credentials, current quotes, uptime, trading access or legal availability.</p><div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">{LIQUIFY_RAILS.map(x=><article key={x.id} className="rounded-xl border border-white/10 bg-white/[.025] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{x.name}</h3><span className={`rounded-full border px-2 py-1 text-[10px] ${statusStyles[x.status as keyof typeof statusStyles]}`}>{x.status}</span></div><p className="mt-2 text-xs leading-relaxed text-white/45">{x.description}</p><p className="mt-3 font-mono text-[10px] text-white/35">{x.networks.join(" · ")}</p>{x.url?<a href={x.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-cyan-200">Provider documentation <ExternalLink className="size-3"/></a>:null}</article>)}</div></section>
 </div>;
}
