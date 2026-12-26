import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,normalizeArchive,readReview} from '../api/markets.mjs';
import {archiveDisplay} from '../api/venue-policy.mjs';
import {render} from '../api/card.mjs';
import {createArtHandler} from '../api/share-art.mjs';
const now=Date.parse('2026-12-26T05:00:00Z'),id='KXFIXTURE-OLD';
const old={ticker:id,event_ticker:'KXFIXTURE',market_type:'binary',status:'finalized',title:'Exact archived fixture',yes_sub_title:'Above 150',no_sub_title:'At or below 150',rules_primary:'Use the specified official value.',close_time:'2026-01-01T01:00:00Z',settlement_ts:'2026-01-01T02:00:00Z',result:'scalar',notional_value_dollars:'1.0000',settlement_value_dollars:'0.3500',yes_ask_dollars:'0.42',no_ask_dollars:'0.59'};
const recent={...old,status:'active',close_time:new Date(now+100000).toISOString()};
const failure=status=>Response.json({}, {status});
function fixture({live=failure(404),historical=Response.json({market:old}),allow=true,scopes=['display','share','export','embed']}={}){
 const calls=[];
 const read=createReader({now:()=>now,featured:false,scopes:()=>scopes,archiveAllowed:()=>allow,
 fetcher:async url=>{calls.push(url);if(url.includes('/historical/'))return historical.clone();if(live instanceof Error)throw live;return live.clone();}});
 return {read,calls};
}
test('Archive permission is independent and default-denied; exact live success never reads archive',async()=>{
 assert.equal(archiveDisplay({}),false);
 assert.equal(archiveDisplay({SENDA_PREDICT_KALSHI_SCOPES:'display,share,export'}),false);
 assert.equal(archiveDisplay({SENDA_PREDICT_KALSHI_ARCHIVE_SCOPES:'display'}),false);
 assert.equal(archiveDisplay({SENDA_PREDICT_KALSHI_SCOPES:'display',SENDA_PREDICT_KALSHI_ARCHIVE_SCOPES:'display'}),true);
 const {read,calls}=fixture({live:Response.json({market:recent})});assert.equal((await read('live',id)).markets[0].open,true);assert.equal(calls.length,1);
 const d=fixture({allow:false});await assert.rejects(d.read('live',id),{status:404});assert.equal(d.calls.length,1);
 const b=fixture({scopes:[]});await assert.rejects(b.read('live',id),{status:403});assert.equal(b.calls.length,0);
});
test('One exact archived detail yields timestamped split payout and display-only scope, no price or claim',async()=>{
 const {read,calls}=fixture();const data=await read('live',id),m=data.markets[0];
 assert.deepEqual(calls.map(x=>new URL(x).pathname),['/trade-api/v2/markets/'+id,'/trade-api/v2/historical/markets/'+id]);
 assert.deepEqual(data.permissions,['display']);assert.equal(m.archive,true);assert.equal(m.result,null);assert.equal(m.settlementKind,'split');
 assert.deepEqual(m.finalSettlement,{yes:.35,no:.65});
 assert.equal(normalizeArchive(id,{...old,market_type:'scalar'},now).settlementKind,'split');assert.equal(m.settledAt,Date.parse(old.settlement_ts));assert.equal(m.open,false);
 for(const field of ['yes','no','bidYes','bidNo','venue'])assert.equal(m[field],null);
 assert.equal(m.position,undefined);assert.equal(m.claim,undefined);
 const binary=normalizeArchive(id,{...old,result:'no',settlement_value_dollars:'0.0000'},now);assert.equal(binary.result,'no');
 assert.deepEqual(binary.finalSettlement,{yes:0,no:1});
});
test('Reject wrong identity, ambiguous or inconsistent terms and settlement evidence',()=>{
 for(const mutate of [{ticker:'KXWRONG'},{event_ticker:''},{yes_sub_title:''},{no_sub_title:'Above 150'},{rules_primary:''},
 {title:''},{status:'determined'},{is_provisional:true},{settlement_ts:undefined},{settlement_ts:'2027-01-01T00:00:00Z'},
 {settlement_ts:'2025-01-01T00:00:00Z'},{notional_value_dollars:undefined},{settlement_value_dollars:undefined},
 {settlement_value_dollars:'1.01'},{result:'yes'},{result:'no'},{result:''},{result:'scalar',settlement_value_dollars:'1.0000'},
 {mve_collection_ticker:'KXCOMBO'}])assert.equal(normalizeArchive(id,{...old,...mutate},now),null,JSON.stringify(mutate));
});
test('No archive for transient failures, wrong live ticker, browse, embed or depth; miss remains unavailable',async()=>{
 for(const live of [failure(429),failure(503),new Error('timeout'),Response.json({market:{...recent,ticker:'KXOTHER'}})]){
  const f=fixture({live});await assert.rejects(f.read('live',id));assert.equal(f.calls.length,1);
 }
 const f=fixture();await assert.rejects(f.read('live',null));await assert.rejects(f.read('live',id,{allowArchive:false}));assert.equal(f.calls.filter(x=>x.includes('historical')).length,0);
 await assert.rejects(readReview(id,async u=>{assert.ok(!u.includes('historical'));return failure(404);},()=>now),{status:404});
 const missing=fixture({historical:failure(404)});await assert.rejects(missing.read('live',id),{status:404});assert.equal(missing.calls.length,2);
 const wrong=fixture({historical:Response.json({market:{...old,ticker:'KXNOTEXACT'}})});await assert.rejects(wrong.read('live',id),{status:404});assert.equal(wrong.calls.length,2);
});
test('A conflicting recently observed live contract cannot be silently replaced by historical terms',async()=>{
 let t=now,calls=0;
 const closed={...old,status:'closed',result:''};
 const read=createReader({now:()=>t,archiveAllowed:()=>true,scopes:()=>['display'],featured:false,fetcher:async u=>{
  calls++;if(u.includes('historical'))return Response.json({market:{...old,rules_primary:'Changed terms'}});
  return calls===1?Response.json({market:closed}):failure(404);
 }});
 assert.equal((await read('live',id)).markets[0].archive,undefined);
 t+=21000;await assert.rejects(read('live',id),{status:404});assert.equal(calls,3);
});
test('Archive metadata cannot enter share cards or embedded views, including cached display',async()=>{
 const {read}=fixture(),scopes=()=>['display','share','export','embed'];
 const html=await render({market:id,mode:'live'},read,scopes,{VERCEL_ENV:'production',SENDA_PREDICT_PUBLIC_SHARING:'true',SENDA_PREDICT_ORIGIN:'https://example.com'});
 assert.match(html,/"archive":true/);assert.doesNotMatch(html,/<title>Exact archived fixture/);assert.match(html,/"permissions":\["display"\]/);
 const embed=await render({market:id,mode:'live',embed:'1'},read,scopes);assert.doesNotMatch(embed,/Exact archived fixture/);
 const handler=createArtHandler({read,scopes});let status;
 const res={setHeader(){},status(n){status=n;return this;},end(){}};
 await handler({method:'GET',query:{mode:'live',market:id,v:'x'}},res);assert.equal(status,503); // blocked live-only read, no archive leakage.
});
