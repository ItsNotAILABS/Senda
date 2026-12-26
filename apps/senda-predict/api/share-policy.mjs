import {createHash} from 'node:crypto';
export const ART_VERSION='senda-v1';
const publicAlias='https://senda-predict.vercel.app';
const httpsOrigin=raw=>{
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port?u.origin:null;}catch{return null;}
};
export function sharePolicy(env=process.env){
 const preview=env.VERCEL_ENV==='preview';
 const deploy=env.VERCEL_URL&&/^[a-z0-9-]+\.vercel\.app$/.test(env.VERCEL_URL)?'https://'+env.VERCEL_URL:null;
 const production=env.VERCEL_ENV==='production';
 return {
  origin:production?(httpsOrigin(env.SENDA_PREDICT_ORIGIN)||deploy||publicAlias):preview?deploy:null,
  publicSharing:production&&env.SENDA_PREDICT_PUBLIC_SHARING==='true'&&!!httpsOrigin(env.SENDA_PREDICT_ORIGIN)
 };
}
export function marketPath(mode,id){
 const query=new URLSearchParams();
 if(mode!=='senda')query.set('mode',mode);
 if(id)query.set('market',id);
 return '/'+(query.size?'?'+query:'');
}
export const artRevision=(mode,m)=>createHash('sha256').update(JSON.stringify([ART_VERSION,mode,m.id,m.title])).digest('hex').slice(0,20);
export function artPath(mode,m){
 if(!m?.id||!m.title)return null;
 return '/api/share-art?'+new URLSearchParams({mode,market:m.id,v:artRevision(mode,m)});
}
