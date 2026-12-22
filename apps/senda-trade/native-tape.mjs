import {createHash} from "node:crypto";
import {USDC,isAddress} from "./core.mjs";
export const CPMM="CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C";
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export function key58(bytes){let n=0n;for(const b of bytes)n=(n<<8n)|BigInt(b);let s="";while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const b of bytes){if(b!==0)break;s="1"+s;}return s;}
const discriminator=createHash("sha256").update("event:SwapEvent").digest().subarray(0,8);
export function decodeSwap(data){
 const b=Buffer.from(data,"base64");
 // Current Raydium CPMM SwapEvent schema; reject other versions rather than guess.
 if(b.length<8||!b.subarray(0,8).equals(discriminator))return null;
 if(b.length!==170||b[88]>1||b[169]>1)throw Error("Unsupported SwapEvent layout");
 return {pool:key58(b.subarray(8,40)),inputRaw:b.readBigUInt64LE(56),outputRaw:b.readBigUInt64LE(64),inputFee:b.readBigUInt64LE(72),outputFee:b.readBigUInt64LE(80),inputMint:key58(b.subarray(89,121)),outputMint:key58(b.subarray(121,153))};
}
export function extractPrints(tx,{pool,mint,decimals,signature,slot,index}){
 if(tx?.meta?.err!==null||!Number.isSafeInteger(tx.blockTime)||tx.slot!==slot||tx.transaction?.signatures?.[0]!==signature)return [];
 const logs=tx.meta.logMessages;
 if(!Array.isArray(logs)||logs.some(x=>typeof x!=="string"||/log truncated/i.test(x)))throw Error("Missing or truncated transaction logs");
 const stack=[],out=[];
 for(let i=0;i<logs.length;i++){
  const line=logs[i],enter=/^Program ([1-9A-HJ-NP-Za-km-z]+) invoke \[(\d+)\]$/.exec(line),leave=/^Program ([1-9A-HJ-NP-Za-km-z]+) (success|failed:.*)$/.exec(line);
  if(enter){if(Number(enter[2])!==stack.length+1)throw Error("Invalid invocation stack");stack.push(enter[1]);continue;}
  if(leave){if(stack.pop()!==leave[1])throw Error("Invalid invocation exit");if(leave[2]!=="success")throw Error("Failed nested invocation; skip transaction");continue;}
  if(stack.at(-1)!==CPMM||!line.startsWith("Program data: "))continue;
  const e=decodeSwap(line.slice(14));if(!e||e.pool!==pool)continue;
  const buy=e.inputMint===USDC&&e.outputMint===mint,sell=e.inputMint===mint&&e.outputMint===USDC;
  if(!buy&&!sell)continue;
  // Curve amounts exclude SPL transfer fees on input and include them on output.
  const baseRaw=buy?e.outputRaw:e.inputRaw,quoteRaw=buy?e.inputRaw:e.outputRaw;
  if(baseRaw<=0n||quoteRaw<=0n)continue;
  const size=Number(baseRaw)/10**decimals,notional=Number(quoteRaw)/1e6,price=notional/size;
  if(!Number.isFinite(price)||price<=0)continue;
  out.push({id:signature+":"+i,signature,slot,index,event:i,t:tx.blockTime,side:buy?"buy":"sell",baseRaw:String(baseRaw),quoteRaw:String(quoteRaw),price,size,notional,pool,mint,source:"Raydium CPMM finalized swap event; curve amounts"});
 }
 if(stack.length)throw Error("Incomplete invocation stack");
 return out;
}
export function buildBars(prints,seconds){
 if(!Number.isSafeInteger(seconds)||seconds<60||seconds>86400)throw Error("Unsupported interval");
 const unique=new Map();for(const p of prints){if(!p.id||!Number.isSafeInteger(p.t)||!Number.isSafeInteger(p.slot)||!Number.isSafeInteger(p.index)||!Number.isSafeInteger(p.event)||![p.price,p.size,p.notional].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0))throw Error("Invalid print");const old=unique.get(p.id);if(old&&JSON.stringify(old)!==JSON.stringify(p))throw Error("Conflicting event");unique.set(p.id,p);}
 const ordered=[...unique.values()].sort((a,b)=>a.slot-b.slot||a.index-b.index||a.event-b.event);
 const buckets=new Map();
 for(const p of ordered){const t=Math.floor(p.t/seconds)*seconds;const b=buckets.get(t)||{t,o:p.price,h:p.price,l:p.price,c:p.price,v:0,baseVolume:0,trades:0,buyVolume:0,sellVolume:0};b.h=Math.max(b.h,p.price);b.l=Math.min(b.l,p.price);b.c=p.price;b.v+=p.notional;b.baseVolume+=p.size;b.trades++;b[p.side==="buy"?"buyVolume":"sellVolume"]+=p.notional;buckets.set(t,b);}
 return [...buckets.values()].sort((a,b)=>a.t-b.t);
}
export async function nativeSample(rpc,{pool,mint,limit=30,seconds=300}){
 if(!isAddress(pool)||!isAddress(mint)||mint===USDC||!Number.isInteger(limit)||limit<1||limit>40)throw Error("Invalid pool sample");
 const cfg={commitment:"finalized"};
 const [account,supply,quoteSupply]=await Promise.all([rpc("getAccountInfo",[pool,{...cfg,encoding:"base64"}]),rpc("getTokenSupply",[mint,cfg]),rpc("getTokenSupply",[USDC,cfg])]);
 if(account?.value?.owner!==CPMM)throw Error("Pool is not owned by the Raydium CPMM program");
 const decimals=supply?.value?.decimals;
 if(!Number.isInteger(decimals)||decimals<0||decimals>18||quoteSupply?.value?.decimals!==6)throw Error("Unverified mint decimals");
 const rows=await rpc("getSignaturesForAddress",[pool,{...cfg,limit}]);
 if(!Array.isArray(rows)||rows.length>limit)throw Error("Invalid signature page");
 const prints=[],blocks=new Map();let rejected=0,examined=0;
 for(const row of rows){
  if(row.err!==null)continue;
  if(typeof row.signature!=="string"||!Number.isSafeInteger(row.slot)){rejected++;continue;}
  try{
   const tx=await rpc("getTransaction",[row.signature,{...cfg,encoding:"json",maxSupportedTransactionVersion: 2}]);
   if(!tx||tx.slot!==row.slot||tx.meta?.err!==null||tx.transaction?.signatures?.[0]!==row.signature)throw Error("Missing transaction");
   const hits=extractPrints(tx,{pool,mint,decimals,signature:row.signature,slot:row.slot,index:0});
   if(hits.length){
    if(!blocks.has(row.slot)){const block=await rpc("getBlock",[row.slot,{...cfg,transactionDetails:"signatures",rewards:false}]);if(!Array.isArray(block?.signatures))throw Error("Missing block order");blocks.set(row.slot,block.signatures);}
    const index=blocks.get(row.slot).indexOf(row.signature);if(index<0)throw Error("Signature absent from block");
    prints.push(...hits.map(p=>({...p,index})));
   }
   examined++;
  }catch{rejected++;}
 }
 const bars=buildBars(prints,seconds);
 return {pool,mint,seconds,examined,rejected,requested:rows.length,prints:prints.sort((a,b)=>b.slot-a.slot||b.index-a.index||b.event-a.event),bars,receivedAt:Date.now(),coverage:"BOUNDED_SAMPLE_NOT_COMPLETE",source:"Solana finalized RPC / Raydium CPMM SwapEvent",unit:"USDC (not USD)"};
}
