import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
const address=z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const frames={"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1H":3600,"2H":7200,"4H":14400,"8H":28800,"12H":43200,"1D":86400} as const;
const tf=z.enum(["1m","3m","5m","15m","30m","1H","2H","4H","8H","12H","1D"]);
const raw=z.string().regex(/^\d{1,40}$/);
const bar=z.object({t:z.number().int().nonnegative(),o:z.number().finite().positive(),h:z.number().finite().positive(),l:z.number().finite().positive(),c:z.number().finite().positive(),v:z.number().finite().nonnegative(),baseRaw:raw,quoteRaw:raw,buyRaw:raw,sellRaw:raw,trades:z.number().int().positive(),firstSlot:z.number().int().nonnegative(),lastSlot:z.number().int().nonnegative()}).refine(b=>b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h)&&BigInt(b.buyRaw)+BigInt(b.sellRaw)===BigInt(b.quoteRaw)&&b.lastSlot>=b.firstSlot);
const response=z.object({schema:z.literal("senda.candles.v1"),mint:address,pool:address,tf,seconds:z.number().int().positive(),unit:z.literal("USDC"),coverage:z.literal("INDEXED_NOT_EXHAUSTIVE"),bars:z.array(bar).max(500),more:z.boolean(),before:z.number().int().nullable(),headUpdatedAt:z.number().int().nullable(),catchingUp:z.boolean(),historyExhausted:z.boolean(),health:z.object({ok:z.boolean(),at:z.number()}).nullable()});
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
  if(x.pool!==pool||x.mint!==data.mint||x.tf!==data.tf||x.seconds!==frames[data.tf]||x.bars.some((b,i)=>b.t%x.seconds!==0||b.t>Math.floor(Date.now()/1000)||i>0&&b.t<=x.bars[i-1].t||data.before!==undefined&&b.t>=data.before)||x.more&&x.before!==x.bars[0]?.t)throw Error("Mismatched candle response");
  return {state:"ready",data:x,reason:"Finalized observed pool events; historical coverage is not exhaustive."};
 }catch{return {state:"unavailable",data:null,reason:"Native candle service did not return valid data; no substitute candles."};}
});
