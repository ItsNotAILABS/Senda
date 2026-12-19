import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {phantomBrowseUrl} from '../public/mobile.mjs';
const market='JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c';
const site='https://senda-predict.vercel.app';
const config={origin:site,approvedOrigin:site,publicSharing:true,mode:'devnet',embedded:false,mobile:true,hasProvider:false,market:{id:market,capability:'devnet-wallet'}};
test('Mobile Phantom Browse reopens only the exact Devnet page without signing data',()=>{
 const browse=new URL(phantomBrowseUrl(config));
 assert.equal(browse.origin,'https://phantom.com');
 assert.equal(browse.pathname, '/ul/browse/'+encodeURIComponent(site+'/?mode=devnet&market='+market));
 assert.equal(browse.searchParams.get('ref'),site);
 assert.deepEqual([...browse.searchParams.keys()],['ref']);
});
test('The handoff stays hidden in private and embedded previews, with noncanonical URLs, providers or unverified markets',()=>{
 for(const configOverride of [
   {publicSharing:false},{embedded:true},{mode:'senda'},{mobile:false},{hasProvider:true},
   {approvedOrigin:'https://protected.vercel.app'},{market:{id:market}},
   {market:{id:market+'&mode=live',capability:'devnet-wallet'}},
   {origin:'http://example.com',approvedOrigin:'http://example.com'},
   {origin:site+'/some-path?token=bad',approvedOrigin:site+'/some-path?token=bad'},
   {origin:'https://test:example@senda-predict.vercel.app',approvedOrigin:'https://test:example@senda-predict.vercel.app'}
 ])assert.equal(phantomBrowseUrl({...config,...configOverride}),null);
});
test('Phone controls target existing unique sections and choose a side before a native order',async()=>{
 const shell=await readFile(new URL('../public/shell.html',import.meta.url),'utf8');
 for(const id of ['market-panel','directory','evidence','native-workspace']){
  assert.equal(shell.split('id="'+id+'"').length,2);
  assert.ok(shell.includes('href="#'+id+'"'));
 }
 assert.match(shell,/id="phone-wallet" hidden/);
 assert.match(shell,/id="native-phantom-browse" hidden rel="noreferrer">/);
 assert.ok(shell.indexOf('id="outcomes"')<shell.indexOf('id="native-workspace"'));
});
