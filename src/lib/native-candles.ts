import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
const address=z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const frames={"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1H":3600,"2H":7200,"4H":14400,"8H":28800,"12H":43200,"1D":86400} as const;
const tf=z.enum(["1m","3m","5m","15m","30m","1H","2H","4H","8H","12H","1D"]);
const raw=z.string().regex(/^\d{1,40}$/);
const bar=z.object({t:z.number().int().nonnegative(),o:z.number().finite().positive(),h:z.number().finite().positive(),l:z.number().finite().positive(),c:z.number().finite().positive(),v:z.number().finite().nonnegative(),baseRaw:raw,quoteRaw:raw,buyRaw:raw,sellRaw:raw,trades:z.number().int().positive(),firstSlot:z.number().int().nonnegative(),lastSlot:z.number().int().nonnegative()}).refine(b=>b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h)&&BigInt(b.buyRaw)+BigInt(b.sellRaw)===BigInt(b.quoteRaw)&&b.lastSlot>=b.firstSlot);
const response=z.object({schema:z.literal("senda.candles.v1"),mint:address,pool:address,tf,seconds:z.number().int().positive(),unit:z.literal("USDC"),coverage:z.enum(["INDEXED_NOT_EXHAUSTIVE","DIRECT_SAMPLE_NOT_EXHAUSTIVE"]),bars:z.array(bar).max(500),more:z.boolean(),before:z.number().int().nullable(),headUpdatedAt:z.number().int().nullable(),catchingUp:z.boolean(),historyExhausted:z.boolean(),health:z.object({ok:z.boolean(),at:z.number()}).nullable(),requested:z.number().int().optional(),rejected:z.number().int().optional()});
export type NativeCandles=z.infer<typeof response>;
const registry=z.array(z.object({pool:address,mint:address})).max(20);
export const getNativeCandles=createServerFn({method:"POST"}).validator((input:unknown)=>z.object({mint:address,tf,before:z.number().int().positive().optional()}).parse(input)).handler(async({data}):Promise<{state:"ready"|"unconfigured"|"unavailable";data:NativeCandles|null;reason:string}>=>{
 const origin=process.env.SENDA_DATA_ORIGIN,token=process.env.SENDA_DATA_TOKEN;
 if(!origin||!token)return {state:"unconfigured",data:null,reason:"Native data service is not configured."};
 try{
  const url=new URL(origin);if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname)))throw Error("Invalid service origin");if(url.username||url.password||url.search||url.hash||token.length<32)throw Error("Invalid service configuration");
  const markets=registry.parse(JSON.parse(process.env.SENDA_DATA_MARKETS||"[]")),matches=markets.filter(m=>m.mint===data.mint);
  if(matches.length!==1)return {state:"unconfigured",data:null,reason:"No unique indexed USDC pool is configured for this mint."};
  const pool=matches[0].pool,request=new URL("/v1/candles",url);request.search=new URLSearchParams({mint:data.mint,pool,tf:data.tf,limit:"500",...(data.before?{to:String(data.before)}:{})}).toString();
  const res=await fetch(request,{headers:{authorization:"Bearer "+token,accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw Error("Service unavailable");const x=response.parse(await res.json());
  if(x.coverage!=="INDEXED_NOT_EXHAUSTIVE"||x.pool!==pool||x.mint!==data.mint||x.tf!==data.tf||x.seconds!==frames[data.tf]||x.bars.some((b,i)=>b.t%x.seconds!==0||b.t>Math.floor(Date.now()/1000)||i>0&&b.t<=x.bars[i-1].t||data.before!==undefined&&b.t>=data.before)||x.more&&x.before!==x.bars[0]?.t)throw Error("Mismatched candle response");
  return {state:"ready",data:x,reason:"Finalized observed pool events; historical coverage is not exhaustive."};
 }catch{return {state:"unavailable",data:null,reason:"Native candle service did not return valid data; no substitute candles."};}
});

// Discovery only uses Raydium's public pool registry; prices/volume come from RPC events.
type DirectSample=import("../../apps/senda-trade/direct-candles.mjs").Sample;
const directCache=new Map<string,{at:number;sample:DirectSample}>(),directInflight=new Map<string,Promise<DirectSample>>();
let activeScans=0;
async function directSample(mint:string){
 const prior=directCache.get(mint);if(prior&&Date.now()-prior.at<60000)return prior.sample;
 const pending=directInflight.get(mint);if(pending)return pending;
 if(activeScans>=2)throw Error("Direct RPC capacity reached");
 activeScans++;
 const job=(async()=>{
  const {collectDirect}=await import("../../apps/senda-trade/direct-candles.mjs");
  const usdc="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",program="CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C";
  if(mint===usdc)throw Error("Base and quote identical");
  const endpoint=new URL(process.env.SENDA_SOLANA_RPC_URL||"https://api.mainnet-beta.solana.com");if(endpoint.protocol!=="https:"||endpoint.username||endpoint.password)throw Error("Invalid RPC");
  const deadline=Date.now()+20000;
  const rpc=async(method:string,params:unknown[])=>{const left=deadline-Date.now();if(left<=0)throw Error("RPC budget reached");const res=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),redirect:"error",signal:AbortSignal.timeout(Math.min(8000,left))});if(!res.ok)throw Error("RPC unavailable");const text=await res.text();if(text.length>16000000)throw Error("RPC response too large");const x=JSON.parse(text);if(x.error||x.id!==1||!Object.hasOwn(x,"result"))throw Error("RPC failure");return x.result;};
  const configured=registry.parse(JSON.parse(process.env.SENDA_DATA_MARKETS||"[]")).filter(m=>m.mint===mint);
  let pool=configured.length===1?configured[0].pool:"";
  if(!pool){
   const u=new URL("https://api-v3.raydium.io/pools/info/mint");u.search=new URLSearchParams({mint1:mint,mint2:usdc,poolType:"standard",poolSortField:"liquidity",sortType:"desc",pageSize:"20",page:"1"}).toString();
   const res=await fetch(u,{signal:AbortSignal.timeout(5000),redirect:"error"});if(!res.ok)throw Error("Pool discovery unavailable");
   const payload=await res.json() as {success?:boolean;data?:{data?:Array<{id?:string;programId?:string;mintA?:{address?:string};mintB?:{address?:string}}>}};
   const selected=payload.success===true&&Array.isArray(payload.data?.data)?payload.data.data.find(p=>p.programId===program&&[p.mintA?.address,p.mintB?.address].includes(mint)&&[p.mintA?.address,p.mintB?.address].includes(usdc)&&address.safeParse(p.id).success):null;
   if(!selected?.id)throw Error("No supported CPMM/USDC pool");pool=selected.id;
  }
  const sample=await collectDirect({rpc,pool,mint});if(directCache.size>=100)directCache.delete(directCache.keys().next().value!);directCache.set(mint,{at:Date.now(),sample});return sample;
 })().finally(()=>{activeScans--;directInflight.delete(mint);});
 directInflight.set(mint,job);return job;
}
export const getDirectNativeCandles=createServerFn({method:"POST"}).validator((input:unknown)=>z.object({mint:address,tf}).parse(input)).handler(async({data}):Promise<{state:"ready"|"unconfigured"|"unavailable";data:NativeCandles|null;reason:string}>=>{
 try{const sample=await directSample(data.mint),{directBars}=await import("../../apps/senda-trade/direct-candles.mjs"),x=response.parse(directBars(sample,data.tf));
 return {state:"ready",data:x,reason:x.bars.length?"Finalized transaction sample; coverage incomplete.":"No decoded swaps in the latest sampled transactions."};}catch{return {state:"unavailable",data:null,reason:"Direct RPC or supported CPMM pool discovery unavailable. Use SENDA Charts for sourced exchange history."};}
});

const flowPrint=z.object({id:z.string().max(120),signature:z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/),slot:z.number().int().nonnegative(),index:z.number().int().nonnegative(),event:z.number().int().nonnegative(),t:z.number().int().positive(),side:z.enum(["buy","sell"]),baseRaw:raw,quoteRaw:raw,pool:address,mint:address}).refine(p=>p.id===p.signature+":"+p.event&&BigInt(p.baseRaw)>0n&&BigInt(p.quoteRaw)>0n);
const flowResponse=z.object({pool:address,mint:address,from:z.number().int(),to:z.number().int(),prints:z.array(flowPrint).max(2000),baseDecimals:z.number().int().min(0).max(18),more:z.boolean(),coverage:z.enum(["INDEXED_NOT_EXHAUSTIVE","DIRECT_SAMPLE_NOT_EXHAUSTIVE"])});
export type NativeFlow=z.infer<typeof flowResponse>;
export const getNativeFlow=createServerFn({method:"POST"}).validator((input:unknown)=>z.object({mint:address,pool:address,from:z.number().int().positive(),to:z.number().int().positive(),source:z.enum(["direct","archive"])}).refine(x=>x.to>x.from&&x.to-x.from<=86400).parse(input)).handler(async({data}):Promise<{data:NativeFlow|null;reason:string}>=>{
 try{
  let payload:unknown;
  if(data.source==="direct"){const s=await directSample(data.mint);if(s.pool!==data.pool)throw Error("Pool changed");payload={...data,baseDecimals:s.baseDecimals,prints:s.prints.filter(p=>{const t=(p as {t:number}).t;return t>=data.from&&t<data.to;}),more:false,coverage:"DIRECT_SAMPLE_NOT_EXHAUSTIVE"};}
  else{const origin=process.env.SENDA_DATA_ORIGIN,token=process.env.SENDA_DATA_TOKEN;if(!origin||!token||token.length<32)throw Error("Archive not configured");const url=new URL(origin);if(url.protocol!=="https:"&&!(url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname)))throw Error("Invalid origin");if(url.username||url.password||url.search||url.hash)throw Error("Invalid origin");const markets=registry.parse(JSON.parse(process.env.SENDA_DATA_MARKETS||"[]"));if(!markets.some(m=>m.pool===data.pool&&m.mint===data.mint))throw Error("Unconfigured pool");const request=new URL("/v1/prints",url);request.search=new URLSearchParams({pool:data.pool,mint:data.mint,from:String(data.from),to:String(data.to)}).toString();const res=await fetch(request,{headers:{authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error("Print window unavailable");payload=await res.json();}
  const x=flowResponse.parse(payload);if(x.coverage!==(data.source==="direct"?"DIRECT_SAMPLE_NOT_EXHAUSTIVE":"INDEXED_NOT_EXHAUSTIVE")||x.pool!==data.pool||x.mint!==data.mint||x.from!==data.from||x.to!==data.to||x.prints.some(p=>p.pool!==x.pool||p.mint!==x.mint||p.t<x.from||p.t>=x.to))throw Error("Print window mismatch");
  return {data:x,reason:"Observed swap events; coverage incomplete."};
 }catch{return {data:null,reason:"The selected print window could not be retrieved."};}
});
