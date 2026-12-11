import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {collectDirect,directBars} from './direct-candles.mjs';
import {FRAMES} from './candle-rollup.mjs';
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const allowed=new Set(['getGenesisHash','getAccountInfo','getSignaturesForAddress','getTransaction','getBlock']);
export function rpcClient(url){
 const u=new URL(url);if(u.protocol!=='https:')throw Error('HTTPS RPC required');
 let id=0;
 return async(method,params)=>{
  if(!allowed.has(method))throw Error('Read-only RPC methods only');
  const requestId=++id;
  const response=await fetch(u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:requestId,method,params}),signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!response.ok)throw Error('RPC HTTP '+response.status);
  const data=await response.json();if(data.id!==requestId||data.error||!Object.hasOwn(data,'result'))throw Error('RPC response rejected');
  return data.result;
 };
}
export function certifySample(sample){
 const checks={nonempty:sample.prints.length>0,coverage:sample.requested>0&&sample.rejected===0,unique:new Set(sample.prints.map(p=>p.id)).size===sample.prints.length};
 const frames={};
 for(const tf of Object.keys(FRAMES)){
  const result=directBars(sample,tf);
  const sum=(rows,key)=>rows.reduce((a,b)=>a+BigInt(b[key]),0n);
  const bars=result.bars;
  checks['conservation:'+tf]=sum(bars,'baseRaw')===sum(sample.prints,'baseRaw')&&sum(bars,'quoteRaw')===sum(sample.prints,'quoteRaw')&&bars.reduce((a,b)=>a+b.trades,0)===sample.prints.length&&bars.every(b=>BigInt(b.buyRaw)+BigInt(b.sellRaw)===BigInt(b.quoteRaw)&&b.h>=Math.max(b.o,b.c)&&b.l<=Math.min(b.o,b.c));
  frames[tf]={bars:bars.length,sha256:sha(bars)};
 }
 return {checks,frames,passed:Object.values(checks).every(Boolean)};
}
export async function certify({rpc,pool,mint,limit=24}){
 const sample=await collectDirect({rpc,pool,mint,limit});
 const math=certifySample(sample);
 return {schema:'senda.native-rpc-cert.v1',cluster:'mainnet-beta',commitment:'finalized',coverage:'BOUNDED_SAMPLE_NOT_EXHAUSTIVE',at:new Date().toISOString(),pool,mint,baseDecimals:sample.baseDecimals,requested:sample.requested,rejected:sample.rejected,prints:sample.prints,printsSha256:sha(sample.prints),...math,status:math.passed?'PASS_BOUNDED_READ_ONLY':'FAIL'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [pool,mint,out,limit='24']=process.argv.slice(2);
  if(!pool||!mint||!out)throw Error('Usage: node certify-native-rpc.mjs POOL MINT RECEIPT.json [LIMIT]');
  const report=await certify({rpc:rpcClient(process.env.SENDA_SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com'),pool,mint,limit:Number(limit)});
  await writeFile(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(report.status);if(!report.passed)process.exitCode=1;
 }catch(e){console.error('Certification blocked or failed:',e.name==='TypeError'?'Network or invalid input':e.message);process.exitCode=1;}
}
