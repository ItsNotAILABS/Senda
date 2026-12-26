import {readMarkets,identity} from './markets.mjs';
import {MODES,envMode,isExternal,venueScopes} from './venue-policy.mjs';
import {artPath,marketPath,sharePolicy} from './share-policy.mjs';
import {readFileSync} from 'node:fs';
const shell=readFileSync(new URL('../public/shell.html',import.meta.url),'utf8');
const esc=x=>String(x).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
export async function render(query={},read=readMarkets,scopes=venueScopes,env=process.env){
 const id=query.market??null, mode=envMode(query.mode,id);
 const bad=!MODES.includes(mode)||(id!==null&&!identity(mode,id));
 let permissions=bad?[]:scopes(mode);
 const blocked=!bad&&(!permissions.includes('display')||(query.embed==='1'&&!permissions.includes('embed')));

 let data=null;
 if(!bad&&!blocked)try{data=await read(mode,id,{allowArchive:query.embed!=='1'});}catch{}
 if(data?.markets?.some(m=>m.archive)){
  if(query.embed==='1')data=null;
  else permissions=permissions.filter(p=>p==='display');
 }
 const market=id&&permissions.includes('share')?data?.markets.find(x=>x.id===id):null;
 const title=market?market.title+' | Senda Predict':'Senda Predict | The event-market desk';
 const description=market?(mode==='devnet'?'Devnet · test tokens only. ':mode==='senda'?'Original Senda forecast. No real-money trading. ':'Market snapshot. ')+market.title:'Original forecasts and independent event-market feeds in one Senda desk.';
 const {origin,publicSharing}=sharePolicy(env);
 const path=marketPath(bad?'senda':mode,id&&!bad&&(!isExternal(mode)||permissions.includes('share'))?id:null);
 const canonical=(origin||'')+path;
 const art=market&&permissions.includes('export')?artPath(mode,market):null;
 const previewImage=market?(art?(origin||'')+art:null):(origin||'')+'/senda-predict-card.jpg';
 const imageTags=previewImage?'<meta property="og:image" content="'+esc(previewImage)+'"><meta name="twitter:image" content="'+esc(previewImage)+'">':'';
 const artById=Object.fromEntries(permissions.includes('export')?(data?.markets??[]).map(m=>[m.id,artPath(mode,m)]):[]);
 const model=JSON.stringify({mode,id:bad?null:id,bad,blocked,permissions,data,origin,publicSharing,artById}).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
 return shell.replace(/%%(TITLE|DESCRIPTION|IMAGE_TAGS|CANONICAL|QUESTION|DATA)%%/g,(_,k)=>({TITLE:esc(title),DESCRIPTION:esc(description),IMAGE_TAGS:imageTags,CANONICAL:esc(canonical),QUESTION:esc(market?.title||'The market is asking.'),DATA:model})[k]);
}
export default async function handler(req,res){
 const embed=req.query?.embed==='1'&&venueScopes(envMode(req.query?.mode,req.query?.market)).includes('embed');
 res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','no-store');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors "+(embed?'https:':"'none'"));
 res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=()');
 if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
 if(req.method==='HEAD')return res.status(200).end();
 return res.send(await render(req.query));
}
