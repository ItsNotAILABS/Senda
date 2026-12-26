import {ImageResponse} from '@vercel/og';
import {readFileSync} from 'node:fs';
import {readMarkets,identity} from './markets.mjs';
import {MODES,venueScopes} from './venue-policy.mjs';
import {artRevision} from './share-policy.mjs';
const background='data:image/webp;base64,'+readFileSync(new URL('../public/senda-art.webp',import.meta.url)).toString('base64');
const h=(type,props,...children)=>({type,props:{...props,children:children.length===1?children[0]:children}});
const div=(style,...children)=>h('div',{style:{display:'flex',...style}},...children);
const labels={senda:'SENDA FORECAST / NOT A TRADE',devnet:'SOLANA DEVNET / TEST TOKENS ONLY',live:'KALSHI / MARKET SNAPSHOT',polymarket:'POLYMARKET GLOBAL / MARKET SNAPSHOT',jupiter:'JUPITER / MARKET SNAPSHOT'};
export function renderArt(mode,m){
 const test=mode==='devnet',accent=test?'#b8d7ff':'#c0ff83',color=test?'#0b1523':'#0b1812';
 const title=m.title.replace(/\s+/gu,' ').trim().slice(0,180),size=title.length>132?43:title.length>88?50:title.length>60?60:70;
 return new ImageResponse(div({flexDirection:'column',position:'relative',width:1200,height:630,backgroundColor:color,color:'#f5f8f6'},
   h('img',{src:background,width:570,height:570,style:{position:'absolute',top:22,right:-4,opacity:.53}}),
   div({position:'absolute',left:0,top:0,width:1200,height:630,backgroundImage:'linear-gradient(90deg,'+color+' 22%, '+color+' 47%, transparent 95%)'}),
   div({position:'absolute',left:38,top:38,width:1124,height:554,border:'1px solid '+(test?'#456484':'#3b6944'),borderRadius:36}),
   div({position:'absolute',left:78,top:83,fontSize:29,letterSpacing:3,fontWeight:700,color:accent},'SENDA  /  PREDICT'),
   div({position:'absolute',left:78,top:155,width:940,height:330,alignItems:'center',fontSize:size,lineHeight:1.06,fontWeight:700,overflow:'hidden'},title),
   div({position:'absolute',left:78,top:525,fontSize:22,letterSpacing:2,fontWeight:600,color:accent},labels[mode])
 ),{width:1200,height:630});
}
export function createArtHandler({read=readMarkets,scopes=venueScopes}={}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(!['GET','HEAD'].includes(req.method))return res.status(405).end();
  const {mode,market,v}=req.query??{};
  if(!MODES.includes(mode)||!identity(mode,market)||typeof v!=='string')return res.status(404).end();
  if(!scopes(mode).includes('export')||!scopes(mode).includes('display'))return res.status(404).end();
  try{
   const data=await read(mode,market,{allowArchive:false}),m=data?.markets.find(x=>x.id===market);
   if(!m||m.archive||artRevision(mode,m)!==v)return res.status(404).end();
   const png=Buffer.from(await renderArt(mode,m).arrayBuffer());
   res.setHeader('Content-Type','image/png');res.setHeader('Content-Length',png.length);
   return res.status(200).end(req.method==='HEAD'?undefined:png);
  }catch{return res.status(503).end();}
 };
}
export default createArtHandler();
