/** Server-only Liquify V2 pass-through. No browser origin/token exposure or signing. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { assessLiquifyComparison } from "@/lib/liquify-quality.mjs";

const mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const amount = z.string().regex(/^[1-9][0-9]{0,19}$/);
const inputSchema = z.object({
 inputMint: mint, outputMint: mint, amount
}).refine(v=>v.inputMint!==v.outputMint,"Mints must differ");
export type LiquifyV2Route={
 venue:string;inputMint:string;outputMint:string;inAmount:string;outAmount:string;
 observedAt:string;cacheAgeMs:number;router:string;priceSource:string;state:"indicative-quote";
};
export type LiquifyV2Comparison={
 schema:"senda.liquify.compare.v2";inputMint:string;outputMint:string;amount:string;
 routes:LiquifyV2Route[];rejected:string[];best?:LiquifyV2Route;
 observedAt:string;executionEnabled:false;note:string;
};
export const compareLiquifyRoutes=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>inputSchema.parse(input))
 .handler(async({data}):Promise<LiquifyV2Comparison>=>{
  if(process.env.SENDA_LIQUIFY_V2_ENABLED!=="true")
   throw Error("Senda Liquify V2 comparison is disabled until the private router is approved.");
  const base=process.env.SENDA_LIQUIFY_ORIGIN;
  const token=process.env.SENDA_ROUTER_INTERNAL_KEY;
  if(!base||!token)throw Error("Private Liquify V2 service not configured");
  const origin=new URL(base);
  if((origin.protocol!=="https:" && !(
   origin.protocol==="http:" && ["127.0.0.1","localhost","::1"].includes(origin.hostname)
  ))||origin.username||origin.password||origin.search||origin.hash)
   throw Error("Unsafe Liquify service origin");
  const endpoint=new URL("/v2/compare",origin);
  endpoint.search=new URLSearchParams(data).toString();
  const response=await fetch(endpoint,{headers:{"accept":"application/json","X-Senda-Router-Key":token},
   signal:AbortSignal.timeout(12000),redirect:"error"});
  if(!response.ok)throw Error("No verified comparative liquidity available");
  const raw:unknown=await response.json();
  const checked=assessLiquifyComparison(raw,data);
  const routes:LiquifyV2Route[]=checked.routes;
  return {schema:"senda.liquify.compare.v2",
   inputMint:data.inputMint,outputMint:data.outputMint,amount:data.amount,
   routes,rejected:checked.rejected,
   ...(checked.best?{best:checked.best}:{}),
   observedAt:checked.inspectedAt,
   executionEnabled:false,
   note:checked.note
  };
 });
