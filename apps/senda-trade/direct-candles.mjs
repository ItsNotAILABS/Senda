import {createHash} from "node:crypto";
import {USDC,isAddress} from "./core.mjs";
import {CPMM,key58,extractPrints} from "./native-tape.mjs";
import {FRAMES,addPrint,publicBar} from "./candle-rollup.mjs";
const cfg={commitment:"finalized"};
const discriminator=createHash("sha256").update("account:PoolState").digest().subarray(0,8);
export function verifyPool(account,mint){
 if(account?.owner!==CPMM||!Array.isArray(account.data)||account.data[1]!=="base64")throw Error("Not a CPMM pool");
 const b=Buffer.from(account.data[0],"base64");
 if(b.length<333||!b.subarray(0,8).equals(discriminator))throw Error("Unsupported pool layout");
 const a=key58(b.subarray(168,200)),z=key58(b.subarray(200,232));
 if(!((a===mint&&z===USDC)||(z===mint&&a===USDC)))throw Error("Pool mint mismatch");
 const decimals=a===mint?b[331]:b[332],quote=a===USDC?b[331]:b[332];
 if(decimals>18||quote!==6)throw Error("Invalid pool decimals");
 return decimals;
}
async function parallel(rows,fn,concurrency=4){
 const out=new Array(rows.length);let next=0;
 await Promise.all(Array.from({length:Math.min(concurrency,rows.length)},async()=>{while(next<rows.length){const i=next++;try{out[i]={ok:true,value:await fn(rows[i])};}catch{out[i]={ok:false};}}}));
 return out;
}
export async function collectDirect({rpc,pool,mint,limit=24}){
 if(!isAddress(pool)||!isAddress(mint)||mint===USDC||!Number.isInteger(limit)||limit<1||limit>40)throw Error("Invalid market");
 const [genesis,account]=await Promise.all([rpc("getGenesisHash",[]),rpc("getAccountInfo",[pool,{...cfg,encoding:"base64"}])]);
 if(genesis!=="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d")throw Error("Wrong network");
 const decimals=verifyPool(account.value,mint);
 const rows=await rpc("getSignaturesForAddress",[pool,{...cfg,limit}]);
 if(!Array.isArray(rows)||rows.length>limit||new Set(rows.map(r=>r.signature)).size!==rows.length||rows.some(r=>!(/^[1-9A-HJ-NP-Za-km-z]{64,88}$/).test(r.signature)||!Number.isSafeInteger(r.slot)||!Object.hasOwn(r,"err")||r.confirmationStatus&&r.confirmationStatus!=="finalized"))throw Error("Invalid signature page");
 const success=rows.filter(r=>r.err===null),blocks=new Map();
 function block(slot){if(!blocks.has(slot))blocks.set(slot,rpc("getBlock",[slot,{...cfg,transactionDetails:"signatures",rewards:false}]));return blocks.get(slot);}
 const scanned=await parallel(success,async row=>{
  const tx=await rpc("getTransaction",[row.signature,{...cfg,encoding:"json",maxSupportedTransactionVersion: 2}]);
  if(!tx||tx.slot!==row.slot||tx.transaction?.signatures?.[0]!==row.signature||tx.meta?.err!==null||!Number.isSafeInteger(tx.blockTime))throw Error("Unresolved transaction");
  const hits=extractPrints(tx,{pool,mint,decimals,signature:row.signature,slot:row.slot,index:0});
  if(!hits.length)return [];
  const b=await block(row.slot);const index=Array.isArray(b?.signatures)?b.signatures.indexOf(row.signature):-1;
  if(index<0)throw Error("Unresolved ordering");
  return hits.map(p=>({...p,index}));
 });
 const prints=scanned.flatMap(r=>r.ok?r.value:[]);
 return {pool,mint,baseDecimals:decimals,prints,requested:rows.length,rejected:scanned.filter(r=>!r.ok).length,receivedAt:Date.now()};
}
export function directBars(sample,tf){
 if(!Object.hasOwn(FRAMES,tf))throw Error("Invalid timeframe");
 const seconds=FRAMES[tf],buckets=new Map(),ids=new Map();
 for(const p of sample.prints){if(p.mint!==sample.mint||p.pool!==sample.pool)throw Error("Market mismatch");if(ids.has(p.id)){if(JSON.stringify(ids.get(p.id))!==JSON.stringify(p))throw Error("Conflicting event");continue;}ids.set(p.id,p);const t=Math.floor(p.t/seconds)*seconds;buckets.set(t,addPrint(buckets.get(t),p,seconds));}
 return {schema:"senda.candles.v1",pool:sample.pool,mint:sample.mint,tf,seconds,unit:"USDC",coverage:"DIRECT_SAMPLE_NOT_EXHAUSTIVE",bars:[...buckets.values()].map(publicBar).sort((a,b)=>a.t-b.t),more:false,before:null,headUpdatedAt:sample.receivedAt,catchingUp:false,historyExhausted:false,health:{ok:sample.rejected===0,at:sample.receivedAt},requested:sample.requested,rejected:sample.rejected};
}
