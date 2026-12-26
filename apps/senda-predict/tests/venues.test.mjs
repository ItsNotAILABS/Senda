import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,normalize} from '../api/markets.mjs';
import {render} from '../api/card.mjs';
import {venueScopes} from '../api/venue-policy.mjs';
const now=Date.parse('2026-12-19T14:45:00Z');
const target='fed-jan27-cut';
const poly={id:'84290',question:'Exact Global Market',active:true,closed:false,outcomes:'["No","Yes"]',outcomePrices:'["0.70","0.30"]',endDate:'2027-01-30T20:00:00Z'};
test('Senda is the provider-independent default with six distinct original, non-financial questions',async()=>{
 const read=createReader({now:()=>now,fetcher:()=>assert.fail('Native forecasts cannot depend on a venue')});
 const {markets}=await read('senda',null);
 assert.equal(markets.length,6);
 assert.equal(new Set(markets.map(m=>m.id)).size,6);
 for(const m of markets){
  assert.equal(m.source,'Senda Forecasts');assert.equal(m.open,true);assert.equal(m.yes,null);assert.equal(m.no,null);
  assert.equal(m.result,null);assert.match(m.verify,/^https:/);assert.match(m.primary,/^YES if/);
 }
 const html=await render({},read);
 assert.match(html,/"mode":"senda"/);
 assert.match(html,/Will the Fed cut rates/);
 assert.doesNotMatch(html,/"source":"Kalshi"/);
});
test('mode-specific deep links round-trip; historical Senda questions remain viewable without indicating a result',async()=>{
 const read=createReader({now:()=>Date.parse('2027-02-02T04:00:00Z')});
 const html=await render({market:target},read);
 assert.match(html,/"open":false/);assert.match(html,/"result":null/);
 assert.match(html,/\?market=fed-jan27-cut/);
 assert.ok(!(await read('senda',null)).markets.some(m=>m.id===target));
 await assert.rejects(read('senda','not-listed'),{status:404});
 assert.match(await render({mode:'foobar',market:target},read),/"bad":true/);
});
test('Unlicensed feeds make no outbound reads; public link and embed do not leak venue title or data',async()=>{
 const fetcher=()=>assert.fail('Unapproved external source contacted');
 const read=createReader({now:()=>now,fetcher,scopes:()=>[]});
 for(const mode of ['live','polymarket','jupiter'])await assert.rejects(read(mode,null),{status:403});
 const guard=()=>['display'];
 const secret=async()=>({markets:[{title:'Venue source marker'}]});
 assert.doesNotMatch(await render({mode:'polymarket',market:'84290',embed:'1'},secret,guard),/Venue source marker/);
 const html=await render({mode:'polymarket',market:'84290'},secret,guard);
 assert.match(html,/"title":"Venue source marker"/);
 assert.doesNotMatch(html,/<title>Venue source marker/);
 assert.deepEqual(venueScopes('live',{SENDA_PREDICT_KALSHI_SCOPES:'share,embed,export'}),[]);
 assert.deepEqual(venueScopes('live',{SENDA_PREDICT_KALSHI_SCOPES:'display,share,trade'}),['display','share']);
});
test('Polymarket is a direct adapter; outcome order is bound and indicative values are never asks',async()=>{
 const calls=[];
 const read=createReader({now:()=>now,scopes:()=>['display'],fetcher:async url=>{
  calls.push(url);
  return Response.json(url.includes('?')?[poly]:poly);
 }});
 let r=await read('polymarket','84290');
 assert.equal(r.markets[0].indicativeYes,.30);assert.equal(r.markets[0].indicativeNo,.70);
 assert.equal(r.markets[0].yes,null);assert.equal(r.markets[0].no,null);
 assert.equal(calls[0],'https://gamma-api.polymarket.com/markets/84290');
 assert.equal(normalize('polymarket',{...poly,outcomes:'["Yes","Maybe"]'},now),null);
 assert.equal(normalize('polymarket',{...poly,closed:true},now).indicativeYes,null);
 assert.equal((await read('polymarket',null)).markets.length,1);
 await assert.rejects(read('polymarket','84291'),{status:404});
});
test('Jupiter public mode does not republish legacy Kalshi rows',async()=>{
 const m={marketId:'X-1',provider:'kalshi',title:'legacy',status:'open',closeTime:now/1000+100};
 const read=createReader({now:()=>now,scopes:()=>['display'],fetcher:async()=>Response.json(m)});
 await assert.rejects(read('jupiter','X-1'),{status:404});
});

test('Catalog exact token identity follows outcome order and rejects collisions',()=>{
 const m=normalize('polymarket',{...poly,clobTokenIds:'["22","11"]'},now);
 assert.deepEqual(m.outcomeIds,{yes:'11',no:'22'});
 assert.equal(m.settlementBasis,'venue-split-possible');
 assert.equal(normalize('polymarket',{...poly,clobTokenIds:'["22","22"]'},now).outcomeIds,null);
});
