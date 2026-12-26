import {artPath} from './share-policy.mjs';
import {parseBook} from '../public/depth.mjs';
import {readSenda} from './senda-markets.mjs';
import {MODES,envMode,venueScopes,archiveDisplay} from './venue-policy.mjs';
const P='https://gamma-api.polymarket.com';
const K='https://external-api.kalshi.com/trade-api/v2';
const D='https://call-for-wallets.vercel.app/api/arena';
const J='https://api.jup.ag/prediction/v1';
const PROGRAM='GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y';
const MINT='3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ';
const ADDRESS=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const TICKER=/^[A-Z0-9][A-Z0-9_.-]{1,119}$/;
const JID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{1,179}$/;
export function identity(mode,id){
 return typeof id==='string'&&id.length<182&&(mode==='senda'?/^[a-z][a-z0-9-]{2,64}$/.test(id):mode==='live'?TICKER.test(id):mode==='polymarket'?/^[1-9][0-9]{0,31}$/.test(id):mode==='jupiter'?JID.test(id):mode==='devnet'?ADDRESS.test(id):false);
}
const clean=(s,n)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,n):'';
const outcomeText=(yes,no)=>({yes:clean(yes,220)||'YES',no:clean(no,220)||'NO'});
const price=x=>typeof x==='string'&&/^(0|1)(\.\d{1,6})?$/.test(x)&&Number(x)>0&&Number(x)<=1?Number(x):null;
const micro=x=>Number.isSafeInteger(x)&&x>0&&x<=1e6?x/1e6:null;
const time=x=>Number.isFinite(x)&&x>0&&x<8_640_000_000_000_000?x:null;
export function normalize(mode,r,now=Date.now(),{archiveScalar=false}={}){
 if(!r||typeof r!=='object')return null;
 if(mode==='live'){
  if(!identity(mode,r.ticker)||!identity(mode,r.event_ticker)||(r.market_type!=='binary'&&!(archiveScalar&&r.market_type==='scalar'))||r.mve_collection_ticker)return null;
  const close=time(Date.parse(r.close_time)), title=clean(r.title,220)||clean(r.yes_sub_title,220);
  if(!close||!title)return null;
  const open=r.status==='active'&&close>now;
  const notional=price(r.notional_value_dollars), finalYes=typeof r.settlement_value_dollars==='string'&&/^0(?:\.0{1,6})?$/.test(r.settlement_value_dollars)?0:price(r.settlement_value_dollars);
  const settled=r.status==='finalized'&&time(Date.parse(r.settlement_ts))!==null&&notional!==null&&finalYes!==null&&finalYes<=notional;
  const result=settled&&r.result==='yes'&&finalYes===notional?'yes':settled&&r.result==='no'&&finalYes===0?'no':null;
  return {id:r.ticker,eventId:r.event_ticker,title,subtitle:clean(r.yes_sub_title,150),close,open,result,notional,finalSettlement:settled?{yes:finalYes,no:Number((notional-finalYes).toFixed(6))}:null,
    outcomeLabels:outcomeText(r.yes_sub_title,r.no_sub_title),settlementBasis:'venue-conditional',
    yes:open?price(r.yes_ask_dollars):null,no:open?price(r.no_ask_dollars):null,bidYes:open?price(r.yes_bid_dollars):null,bidNo:open?price(r.no_bid_dollars):null,category:/^KX(?:BTC|ETH|SOL|XRP|DOGE|CRYPTO)/.test(r.ticker)?'crypto':null,primary:clean(r.rules_primary,4000),secondary:clean(r.rules_secondary,4000),rules:[clean(r.rules_primary,4000),clean(r.rules_secondary,4000)].filter(Boolean),
    source:'Kalshi',venue:'https://kalshi.com/markets/'+r.event_ticker.toLowerCase(),verify:K+'/markets/'+r.ticker,
    activity:Math.max(0,Number(r.volume_24h_fp)||0)};
 }
 if(mode==='polymarket'){
  const decode=v=>{try{return typeof v==='string'?JSON.parse(v):v;}catch{return null;}};
  const outcomes=decode(r.outcomes), prices=decode(r.outcomePrices);
  const normalized=Array.isArray(outcomes)?outcomes.map(x=>typeof x==='string'?x.trim().toLowerCase():''):[];
  if(!identity(mode,r.id)||normalized.length!==2||!normalized.includes('yes')||!normalized.includes('no'))return null;
  const tokens=decode(r.clobTokenIds), tokenId=x=>typeof x==='string'&&/^[1-9][0-9]{0,77}$/.test(x)&&BigInt(x)<(1n<<256n);
  const outcomeIds=Array.isArray(tokens)&&tokens.length===2&&tokens.every(tokenId)&&tokens[0]!==tokens[1]?{yes:tokens[normalized.indexOf('yes')],no:tokens[normalized.indexOf('no')]}:null;
  const title=clean(r.question,220),close=time(Date.parse(r.endDate));
  if(!title||!close||typeof r.active!=='boolean'||typeof r.closed!=='boolean')return null;
  const open=r.active&&!r.closed&&now<close;
  const indicative=label=>open&&Array.isArray(prices)&&prices.length===2?price(String(prices[normalized.indexOf(label)])):null;
  return {id:r.id,title,subtitle:'Polymarket Global · indicative only',close,open,result:null,
    yes:null,no:null,bidYes:null,bidNo:null,indicativeYes:indicative('yes'),indicativeNo:indicative('no'),
    outcomeIds,settlementBasis:'venue-split-possible',source:'Polymarket Global',primary:clean(r.description,4000),rules:[],activity:0,
    verify:P+'/markets/'+r.id,capability:'catalog-only'};
 }
 if(mode==='jupiter'){
  if(!identity(mode,r.marketId)||!['polymarket','kalshi'].includes(r.provider))return null;
  const leg=clean(r.title,220), parent=clean(r.eventTitle,220);
  const title=parent&&leg&&parent!==leg&&leg.length<32?clean(parent+' · '+leg,220):leg||parent,close=time(Number(r.closeTime)*1000);
  if(!title||!close)return null;
  const open=r.status==='open'&&close>now;
  return {id:r.marketId,title,subtitle:clean(r.eventTitle,150),close,open,result:null,reportedResult:['yes','no'].includes(r.result)?r.result:null,settlementBasis:'venue-split-possible',
   yes:open?micro(r.pricing?.buyYesPriceUsd):null,no:open?micro(r.pricing?.buyNoPriceUsd):null,bidYes:open?micro(r.pricing?.sellYesPriceUsd):null,bidNo:open?micro(r.pricing?.sellNoPriceUsd):null,category:clean(r.category,50).toLowerCase()||null,primary:clean(r.rulesPrimary,4000),secondary:clean(r.rulesSecondary,4000),rules:[clean(r.rulesPrimary,4000),clean(r.rulesSecondary,4000)].filter(Boolean),
   source:'Jupiter · '+(r.provider==='kalshi'?'Kalshi (legacy)':'Polymarket'),venue:r.provider==='kalshi'?null:'https://jup.ag/prediction',verify:'https://docs.jup.ag/user-docs/trade/predict',activity:0};
 }
 if(!identity(mode,r.address))return null;
 const title=clean(r.name,220),close=time(r.endTs*1000);
 if(!title||!close)return null;
 return {id:r.address,title,subtitle:'Predict PM-AMM',close,open:r.resolved===false&&close>now,result:null,yes:null,no:null,rules:[],
   source:'Predict PM-AMM · Solana devnet',venue:'https://call-for-wallets.vercel.app/arena?market='+r.address,
   verify:'https://explorer.solana.com/address/'+r.address+'?cluster=devnet',activity:0};
}
// Archives contain settled contracts only. Require exact identity, complete outcome terms,
// and a consistent venue payout; never use historical price fields as executable data.
export function normalizeArchive(id,r,now){
 const m=normalize('live',r,now,{archiveScalar:true});
 const settledAt=time(Date.parse(r?.settlement_ts));
 if(!m||m.id!==id||m.open||m.close>now||!settledAt||settledAt>now||settledAt<m.close||
    r.is_provisional===true||r.status!=='finalized'||!m.finalSettlement||
    !clean(r.title,220)||!clean(r.yes_sub_title,220)||!clean(r.no_sub_title,220)||
    clean(r.yes_sub_title,220).toLowerCase()===clean(r.no_sub_title,220).toLowerCase()||!m.primary)return null;
 const {yes,no}=m.finalSettlement;
 // A yes/no label must agree with the full payout. A scalar result is not a binary win.
 const split=r.result==='scalar'&&yes>0&&no>0;
 if(!m.result&&!split)return null;
 return {...m,source:'Kalshi · historical archive',archive:true,settledAt,
  settlementKind:split?'split':'binary',verify:K+'/historical/markets/'+encodeURIComponent(id),
  venue:null,open:false,yes:null,no:null,bidYes:null,bidNo:null,activity:0};
}
async function get(fetcher,url,headers={},deadline=8500){
 const response=await fetcher(url,{headers:{accept:'application/json',...headers},signal:AbortSignal.timeout(deadline),redirect:'error'});
 if(!response.ok)throw Object.assign(new Error('Provider unavailable'),{status:response.status});
 return response.json();
}
export function createReader({fetcher=fetch,now=Date.now,key=()=>process.env.JUPITER_API_KEY||process.env.JUP_API_KEY,featured=fetcher===fetch,scopes=venueScopes,archiveAllowed=archiveDisplay,nativeReader=fetcher===fetch?async id=>(await import('./native.mjs')).readNativeMarkets(id):null}={}){
 const running=new Map(), cache=new Map();
 return async function markets(mode,id,{allowArchive=true}={}){
  if(!MODES.includes(mode)||(id!==null&&!identity(mode,id)))throw Object.assign(new Error('Invalid market'),{status:400});
  const permissions=scopes(mode);
  if(!permissions.includes('display'))throw Object.assign(new Error('Market feed not enabled'),{status:403});
  if(mode==='senda'){
   const observedAt=now(), markets=readSenda(id,observedAt);
   if(id&&!markets.length)throw Object.assign(new Error('Unknown Senda forecast'),{status:404});
   return {mode,observedAt,markets,permissions};
  }
  const archive=mode==='live'&&!!id&&allowArchive&&archiveAllowed();
  const k=permissions.join(',')+':'+mode+':'+(id||'')+':'+archive, prior=cache.get(k);
  if(prior&&now()-prior.observedAt<20_000&&prior.markets.every(m=>!m.open||m.close>now()))return prior;
  if(running.has(k))return running.get(k);
  const task=(async()=>{
   let raw, featuredIds=new Set();
   if(mode==='live'){
    if(archive){
     // Only a genuine 404 from the exact live endpoint permits one exact archive request.
     let j;
     try{j=await get(fetcher,K+'/markets/'+encodeURIComponent(id),{},5500);}
     catch(e){
      if(e.status!==404)throw e;
      const h=await get(fetcher,K+'/historical/markets/'+encodeURIComponent(id),{},4000);
      const t=now(),m=normalizeArchive(id,h?.market,t);
      // If this process previously observed exact live terms, reject conflicting handoff.
      const known=prior?.markets?.find(x=>x.id===id&&!x.archive);
      const terms=x=>JSON.stringify([x.eventId,x.title,x.outcomeLabels,x.primary,x.secondary]);
      if(!m||(known&&terms(known)!==terms(m)))throw Object.assign(new Error('Archived contract unavailable or unresolved'),{status:404});
      const out={mode,observedAt:t,markets:[m],permissions:['display']};
      if(cache.size>=72)cache.delete(cache.keys().next().value);
      cache.set(k,out);return out;
     }
     raw=[j.market];
    }else{
    const [j,crypto]=await Promise.all([
     get(fetcher,id?K+'/markets/'+encodeURIComponent(id):K+'/markets?limit=150&status=open&mve_filter=exclude'),
     !id&&featured?get(fetcher,K+'/markets?limit=5&status=open&mve_filter=exclude&series_ticker=KXSOL15M',{},3500).catch(()=>null):null,
    ]);
    const extras=Array.isArray(crypto?.markets)?crypto.markets.filter(r=>r?.ticker?.startsWith('KXSOL15M-')):[];
    featuredIds=new Set(extras.map(r=>r.ticker));
    raw=id?[j.market]:Array.isArray(j.markets)?[...j.markets,...extras]:null;
    }
   }else if(mode==='polymarket'){
    const j=await get(fetcher,id?P+'/markets/'+encodeURIComponent(id):P+'/markets?limit=100&active=true&closed=false');
    raw=id?[j]:j;
   }else if(mode==='jupiter'){
    const token=key();
    const j=await get(fetcher,id?J+'/markets/'+encodeURIComponent(id):J+'/events?includeMarkets=true&start=0&end=30',token?{'x-api-key':token}:{});
    raw=(id?[j]:j.data?.flatMap(ev=>Array.isArray(ev.markets)?ev.markets.map(m=>({...m,eventTitle:ev.metadata?.title,category:ev.category,closeTime:m.closeTime??(Date.parse(ev.metadata?.closeTime)/1000)})):[]))?.filter(m=>m?.provider==='polymarket');
   }else if(nativeReader){
    const j=await nativeReader(id);
    if(j.network!=='devnet'||j.program!==PROGRAM||j.collateralMint!==MINT||!Array.isArray(j.markets))throw Error('Unexpected PM-AMM directory');
    const t=now(),marks=j.markets.filter(x=>identity('devnet',x.id)&&(!id||x.id===id)).map(x=>({
     id:x.id,title:x.title,subtitle:'Solana PM-AMM · test tokens only',source:'Senda PM-AMM · Devnet',
     close:x.close,open:x.open,result:x.winning,marketStatus:x.resolved?'resolved':x.open?'open':'closed',
     yes:null,no:null,indicativeYes:x.mark,indicativeNo:x.mark===null?null:1-x.mark,
     verify:'https://explorer.solana.com/address/'+x.id+'?cluster=devnet',rules:[],
     settlementBasis:'devnet-binary',primary:'The question is recorded on Solana Devnet. A final outcome is shown only when recorded by this market’s on-chain resolution authority.',
     secondary:'Resolution authority: '+x.authority+'. No independent oracle or dispute process is asserted for this test market.',
     activity:0,capability:'devnet-wallet'
    }));
    if(id&&!marks.length)throw Object.assign(new Error('Market not found'),{status:404});
    const out={mode,observedAt:t,markets:marks,permissions};
    if(cache.size>=72)cache.delete(cache.keys().next().value);
    cache.set(k,out);return out;
   }else{
    const j=await get(fetcher,id?D+'?op=market&market='+id:D+'?op=markets');
    if(j.network!=='devnet'||j.program!==PROGRAM||(id&&j.collateralMint!==MINT))throw Error('Unexpected test network');
    raw=id?[j.market]:j.markets;
   }
   if(!Array.isArray(raw))throw Error('Invalid provider response');
   const t=now(),unique=new Map();
   for(const m of raw.map(r=>normalize(mode,r,t)))if(m&&(id?m.id===id:m.open))unique.set(m.id,m);
   const preferred=m=>Number(featuredIds.has(m.id)&&m.close-t>=180000&&m.yes!==null&&m.no!==null);
   const rows=[...unique.values()].sort((a,b)=>preferred(b)-preferred(a)||b.activity-a.activity||a.close-b.close).slice(0,40);
   if(id&&!rows.length)throw Object.assign(new Error('Contract was not verified'),{status:404});
   const out={mode,observedAt:t,markets:rows,permissions};
   if(cache.size>=72)cache.delete(cache.keys().next().value);
   cache.set(k,out);return out;
  })();
  running.set(k,task);
  try{return await task;}finally{running.delete(k);}
 };
}
export const readMarkets=createReader();
export async function readReview(id,fetcher=fetch,now=Date.now){
 if(!identity('live',id))throw Object.assign(new Error('Invalid market identifier'),{status:400});
 const base=K+'/markets/'+encodeURIComponent(id);
 const fresh=await get(fetcher,base);
 const m=normalize('live',fresh?.market,now());
 if(!m||m.id!==id||!m.open)throw Object.assign(new Error('This contract is not open for review.'),{status:409});
 const raw=await get(fetcher,base+'/orderbook?depth=10');
 const book=parseBook(raw),t=now();
 if(t>=m.close)throw Object.assign(new Error('This contract closed during review.'),{status:409});
 if(!book)throw Error('Book unavailable');
 return {id:m.id,source:m.source,book,observedAt:t,expiresAt:Math.min(m.close,t+12000),execution:'not-enabled'};
}
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).json({error:'Read only'});
 const id=req.query?.market??null,mode=envMode(req.query?.mode,id);
 try{if(MODES.includes(mode)&&!venueScopes(mode).includes('display'))return res.status(403).json({error:'Market feed not enabled'});if(req.query?.view==='review'){if(mode!=='live')return res.status(400).json({error:'No verified depth review for this source.'});return res.json(await readReview(id));}
 const embedded=req.query?.view==='embed';
 if(embedded&&!venueScopes(mode).includes('embed'))return res.status(403).json({error:'Market feed not enabled'});
 const j=await readMarkets(mode,id,{allowArchive:!embedded});return res.json(j.permissions.includes('export')?{...j,markets:j.markets.map(m=>({...m,art:artPath(mode,m)}))}:j);}
 catch(e){return res.status([400,403,404,409].includes(e.status)?e.status:503).json({error:e.status===400?'Invalid market identifier':e.status===404?'Contract unavailable':e.status===409?'This contract is no longer open.':'Market source unavailable'});}
}
