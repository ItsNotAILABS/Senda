import test from 'node:test';
import assert from 'node:assert/strict';
import {render} from '../api/card.mjs';
import {createArtHandler} from '../api/share-art.mjs';
import {artPath,sharePolicy} from '../api/share-policy.mjs';
const id='JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c';
const m={id,title:'Will SOL close above $150 & stay there?'};
const read=async()=>({markets:[m]});
const scopes=()=>['display','share','export','embed'];
const env={VERCEL_ENV:'preview',VERCEL_URL:'senda-reviewed-preview.vercel.app',SENDA_PREDICT_ORIGIN:'https://senda-predict.vercel.app',SENDA_PREDICT_PUBLIC_SHARING:'true'};
function boot(html){return JSON.parse(html.match(/id="boot" type="application\/json">([^<]+)<\/script>/)[1]);}
const unescape=s=>s.replaceAll('&amp;','&');
function response(){
 return {headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},end(bytes){this.bytes=bytes;return this;}};
}
test('Preview canonical, exact H1, X and OG metadata and download agree; no production alias drift',async()=>{
 const html=await render({mode:'devnet',market:id},read,scopes,env);
 const path=artPath('devnet',m),origin='https://senda-reviewed-preview.vercel.app';
 assert.ok(html.includes('<h1 id="question">Will SOL close above $150 &amp; stay there?</h1>'));
 assert.equal(unescape(html.match(/rel="canonical" href="([^"]+)/)[1]),origin+'/?mode=devnet&market='+id);
 for(const r of [/property="og:image" content="([^"]+)/,/name="twitter:image" content="([^"]+)/])assert.equal(unescape(html.match(r)[1]),origin+path);
 assert.equal(boot(html).artById[id],path);assert.equal(boot(html).publicSharing,false);
 const query=Object.fromEntries(new URL(path,origin).searchParams);
 const out=await createArtHandler({read,scopes})({method:'GET',query},response());
 assert.equal(out.code,200);assert.equal(out.headers['Content-Type'],'image/png');
 assert.equal(out.bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.deepEqual([out.bytes.readUInt32BE(16),out.bytes.readUInt32BE(20)],[1200,630]);
 const changed=await createArtHandler({read:async()=>({markets:[{...m,title:'Different question'}]}),scopes})({method:'GET',query},response());
 assert.equal(changed.code,404);
});
test('Exact artwork is opt-in to export and never renders an unlicensed external feed',async()=>{
 let calls=0;
 const query=Object.fromEntries(new URL(artPath('live',{...m,id:'KXTEST'}),'https://senda.test').searchParams);
 const out=await createArtHandler({scopes:()=>['display','share'],read:async()=>{calls++;return {markets:[]};}})({method:'GET',query},response());
 assert.equal(out.code,404);assert.equal(calls,0);
 assert.equal(sharePolicy({...env,VERCEL_ENV:'production'}).publicSharing,true);
 assert.equal(sharePolicy({...env,VERCEL_ENV:'production',SENDA_PREDICT_ORIGIN:'http://bad.test'}).publicSharing,false);
 assert.equal(sharePolicy({VERCEL_ENV:'production',SENDA_PREDICT_ORIGIN:'https://senda.test'}).publicSharing,false);
});
