import {randomUUID,createHash} from 'node:crypto';
import {calculate} from './finance-contract.mjs';
const ALPHABET='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const TOKEN='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const GENESIS='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
export function decode58(s,size){
 if(typeof s!=='string'||s.length<1||s.length>100)throw Error('Invalid base58');
 let n=0n;for(const c of s){const i=ALPHABET.indexOf(c);if(i<0)throw Error('Invalid base58');n=n*58n+BigInt(i);}
 const hex=n.toString(16);const b=Buffer.concat([Buffer.alloc(s.match(/^1*/)[0].length),n?Buffer.from(hex.padStart(hex.length+hex.length%2,'0'),'hex'):Buffer.alloc(0)]);
 if(size!==undefined&&b.length!==size)throw Error('Invalid base58 size');return b;
}
const address=s=>{decode58(s,32);return s;};
const slot=x=>{if(!Number.isSafeInteger(x)||x<1)throw Error('Invalid slot');return x;};
const uint=x=>{if(typeof x!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(x)||BigInt(x)>18446744073709551615n)throw Error('Invalid u64');return BigInt(x);};
const shape=(x,keys)=>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw Error('Invalid fields');return x;};
export async function boundedJson(url,options,request=fetch,max=262144){
 const r=await request(url,{...options,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});
 if(!r.ok||!r.body)throw Error('Upstream unavailable');
 const rd=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('Response too large');chunks.push(value);}}finally{await rd.cancel().catch(()=>{});}
 return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
const https=(s,root=false)=>{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password||u.hash||(root&&(u.search||u.pathname!=='/'||u.port)))throw Error('Invalid configured origin');return u;};
export function validateWallet(x){shape(x,['address']);return address(x.address);}
export function validatePayment(x){
 shape(x,['signature','recipient','reference','cents']);decode58(x.signature,64);address(x.recipient);address(x.reference);
 if(x.reference===x.recipient||x.reference===USDC||!Number.isSafeInteger(x.cents)||x.cents<1||x.cents>1000000)throw Error('Invalid payment terms');return x;
}
async function rpc(env,request){
 if(!env.SENDA_FINTECH_SOLANA_RPC)throw Error('RPC not configured');
 const url=https(env.SENDA_FINTECH_SOLANA_RPC);
 const call=async(method,params=[])=>{
  const id=randomUUID(),r=await boundedJson(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id,method,params})},request,1048576);
  if(r?.id!==id||r.jsonrpc!=='2.0'||r.error||!Object.hasOwn(r,'result'))throw Error('RPC response invalid');return r.result;
 };
 if(await call('getGenesisHash')!==GENESIS)throw Error('RPC cluster mismatch');
 return call;
}
export async function walletBalance(x,{env={},request=fetch}={}){
 const owner=validateWallet(x),call=await rpc(env,request);
 const b=await call('getBalance',[owner,{commitment:'finalized'}]);
 if(!Number.isSafeInteger(b?.value)||b.value<0)throw Error('Invalid or unsafe balance');
 return {network:'solana-mainnet',address:owner,lamports:String(b.value),slot:slot(b.context?.slot),finality:'finalized',ownershipVerified:false};
}
// Supports direct top-level SPL TransferChecked with one readonly reference.
// This is evidence for supplied terms, not a unique invoice credit.
export function verifyPayment(tx,x){
 validatePayment(x);
 const base={network:'solana-mainnet',signature:x.signature,recipient:x.recipient,reference:x.reference,cents:x.cents,asset:'USDC',invoiceCredited:false};
 if(tx===null)return {...base,status:'not-found-at-finality'};
 const observedSlot=slot(tx?.slot),m=tx?.transaction?.message,meta=tx?.meta;
 if(!m||!meta||tx.transaction.signatures?.[0]!==x.signature)throw Error('Invalid transaction');
 if(meta.err!==null)return {...base,slot:observedSlot,status:'failed'};
 const staticKeys=m.accountKeys,loaded=meta.loadedAddresses??{writable:[],readonly:[]};
 if(!Array.isArray(staticKeys)||!Array.isArray(loaded.writable)||!Array.isArray(loaded.readonly)||!m.header||!Array.isArray(m.instructions))throw Error('Invalid message');
 const keys=[...staticKeys,...loaded.writable,...loaded.readonly];if(keys.length>256||new Set(keys).size!==keys.length)throw Error('Invalid account keys');
 keys.forEach(address);
 const {numRequiredSignatures:signers,numReadonlySignedAccounts:roSigned,numReadonlyUnsignedAccounts:roUnsigned}=m.header;
 if(![signers,roSigned,roUnsigned].every(Number.isSafeInteger)||signers<1||signers>staticKeys.length||roSigned<0||roSigned>signers||roUnsigned<0||roUnsigned>staticKeys.length-signers)throw Error('Invalid header');
 const ref=staticKeys.indexOf(x.reference),expected=BigInt(x.cents)*10000n;
 const no=()=>({...base,slot:observedSlot,status:'terms-not-matched'});
 if(ref<signers||ref<staticKeys.length-roUnsigned||ref<0)return no();
 const pre=meta.preTokenBalances,post=meta.postTokenBalances;
 if(!Array.isArray(pre)||!Array.isArray(post))throw Error('Missing token evidence');
 const rows=(list)=>{const map=new Map();for(const row of list){if(!Number.isSafeInteger(row.accountIndex)||row.accountIndex<0||row.accountIndex>=keys.length||map.has(row.accountIndex))throw Error('Invalid token balances');map.set(row.accountIndex,row);}return map;};
 const before=rows(pre),after=rows(post);
 const amount=(row)=>{if(!row)return 0n;if(row.owner!==x.recipient||row.mint!==USDC||row.uiTokenAmount?.decimals!==6)throw Error('Token identity changed');return uint(row.uiTokenAmount.amount);};
 let hits=0;
 for(const ix of m.instructions){
  if(keys[ix.programIdIndex]!==TOKEN||!Array.isArray(ix.accounts)||ix.accounts.length!==5||ix.accounts[4]!==ref)continue;
  const [source,mint,dest,authority]=ix.accounts;
  if(new Set(ix.accounts).size!==5||!ix.accounts.every(i=>Number.isSafeInteger(i)&&i>=0&&i<keys.length)||keys[mint]!==USDC||authority>=signers)continue;
  const data=decode58(ix.data);if(data.length!==10||data[0]!==12||data[9]!==6||data.readBigUInt64LE(1)!==expected)continue;
  const p=after.get(dest);if(p?.owner!==x.recipient||p?.mint!==USDC)continue;
  if(amount(p)-amount(before.get(dest))===expected)hits++;
 }
 // Require exactly one matching instruction and exact aggregate recipient change.
 const sum=map=>[...map.values()].filter(v=>v.owner===x.recipient&&v.mint===USDC).reduce((a,b)=>a+amount(b),0n);
 if(hits!==1||sum(after)-sum(before)!==expected)return no();
 return {...base,slot:observedSlot,status:'finalized-transfer-matched',receivedRaw:expected.toString(),finality:'finalized'};
}
export async function paymentVerify(x,{env={},request=fetch}={}){
 validatePayment(x);const call=await rpc(env,request);
 return verifyPayment(await call('getTransaction',[x.signature,{encoding:'json',commitment:'finalized',maxSupportedTransactionVersion: 2}]),x);
}
export function riskExposure(x){
 shape(x,['collateralCents','notionalCents','adverseMoveBps']);
 const {collateralCents:c,notionalCents:n,adverseMoveBps:b}=x;
 if(!Number.isSafeInteger(c)||c<1||c>1e12||!Number.isSafeInteger(n)||n<1||n>1e12||!Number.isSafeInteger(b)||b<0||b>10000)throw Error('Invalid exposure');
 const loss=(BigInt(n)*BigInt(b)+9999n)/10000n;
 return {collateralCents:String(c),notionalCents:String(n),leverageBps:(BigInt(n)*10000n/BigInt(c)).toString(),illustrativeAdverseLossCents:loss.toString(),remainingCollateralCents:(BigInt(c)-loss).toString(),model:'linear scenario; excludes liquidation, funding, fees and gaps',executionEnabled:false};
}
export async function releaseCatalog({env={},request=fetch}={}){
 const origin=https(env.SENDA_COMPUTE_ORIGIN,true),program=address(env.SENDA_COMPUTE_PROGRAM);
 const data=await boundedJson(new URL('/v1/services',origin),{},request);
 if(!Array.isArray(data)||data.length>100)throw Error('Invalid release catalog');
 const seen=new Set();
 const releases=data.map(v=>{
  const service=address(v.service);
  if(seen.has(service)||v.program!==program||v.abi!=='serviceonsolana/i32/v1'||!/^[a-f0-9]{64}$/.test(v.sha256))throw Error('Invalid release manifest');
  seen.add(service);return {service,program,abi:v.abi,sha256:v.sha256};
 });
 return {releases,source:'configured-portable-runtime',chainVerified:false,executionEnabled:false};
}
export async function pathCatalog({env={},request=fetch}={}){
 const origin=https(env.SENDA_PATH_ORIGIN,true),program=address(env.SENDA_PATH_PROGRAM);
 const data=await boundedJson(new URL('/api/trading/path-markets',origin),{},request);
 if(data?.network!=='devnet'||data.program!==program||!Array.isArray(data.markets)||data.markets.length>100)throw Error('Invalid path registry');
 const markets=data.markets.map(v=>{
  address(v.address);if(!Number.isInteger(v.mode)||v.mode<0||v.mode>3||!Number.isInteger(v.state)||v.state<0||v.state>2||!Array.isArray(v.pools)||v.pools.length!==9)throw Error('Invalid path market');
  if(v.pools.reduce((a,b)=>a+uint(b),0n)!==uint(v.total))throw Error('Pool mismatch');
  if(!Number.isSafeInteger(v.start)||!Number.isSafeInteger(v.interval)||v.start<0||v.interval<1)throw Error('Invalid schedule');
  return {address:v.address,mode:v.mode,state:v.state,start:v.start,interval:v.interval,total:v.total,pools:v.pools};
 });
 return {network:'devnet',program,slot:slot(data.slot),markets,source:'configured-path-registry',independentlyVerified:false,executionEnabled:false};
}
export const treasuryAllocation=x=>calculate('allocation',x);

export async function verifyArtifact(x,{env={},request=fetch}={}){
 shape(x,['service','sha256']);const service=address(x.service);
 if(typeof x.sha256!=='string'||!/^[a-f0-9]{64}$/.test(x.sha256))throw Error('Invalid artifact digest');
 const catalog=await releaseCatalog({env,request});
 const release=catalog.releases.find(v=>v.service===service&&v.sha256===x.sha256);
 if(!release)throw Error('Release not found or digest mismatch');
 const origin=https(env.SENDA_COMPUTE_ORIGIN,true);
 const r=await request(new URL('/v1/services/'+service+'/artifact',origin),{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(7000)});
 if(!r.ok||!r.body)throw Error('Artifact unavailable');
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)throw Error('Artifact too large');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=Buffer.concat(chunks),digest=createHash('sha256').update(bytes).digest('hex');
 if(digest!==release.sha256||!WebAssembly.validate(bytes))throw Error('Artifact integrity mismatch');
 return {service,program:release.program,sha256:digest,bytes:size,artifactVerified:true,chainVerified:false,executionEnabled:false};
}
export async function perpDepth(x,{env={},request=fetch,now=Date.now()}={}){
 shape(x,['coin']);if(!['BTC','ETH','SOL'].includes(x.coin))throw Error('Unsupported symbol');
 if(env.SENDA_CYBER_ENABLED!=='true'||!env.SENDA_CYBER_KEY)throw Error('CYBER not configured');
 const url=new URL('/v1/book',https(env.SENDA_CYBER_ORIGIN,true));url.searchParams.set('coin',x.coin);
 const b=await boundedJson(url,{headers:{'X-Cyber-Key':env.SENDA_CYBER_KEY,accept:'application/json'}},request,32768);
 if(b?.coin!==x.coin||!Number.isSafeInteger(b.time)||b.time<now-30000||b.time>now+5000||!Array.isArray(b.levels)||b.levels.length!==2)throw Error('Invalid or stale book');
 const decimal=v=>{if(typeof v!=='string'||!/^[0-9]{1,24}(\.[0-9]{1,18})?$/.test(v)||!/[1-9]/.test(v))throw Error('Invalid decimal');return v;};
 const levels=b.levels.map(rows=>{if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid depth');return rows.map(v=>{if(!Number.isSafeInteger(v.n)||v.n<1)throw Error('Invalid count');return {price:decimal(v.px),size:decimal(v.sz),orders:v.n};});});
 return {coin:x.coin,venue:'Hyperliquid',observedAt:b.time,bids:levels[0],asks:levels[1],kind:'reference-perpetual-depth',executionEnabled:false};
}
