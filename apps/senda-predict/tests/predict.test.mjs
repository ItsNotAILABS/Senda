import test from 'node:test';
import assert from 'node:assert/strict';
import {createReader,normalize} from '../api/markets.mjs';
import {render} from '../api/card.mjs';
const now=1797670000000,close=new Date(now+300000).toISOString();
const live={ticker:'KXSOL-2026',event_ticker:'KXSOL',market_type:'binary',status:'active',title:'Will SOL above $150?',close_time:close,yes_ask_dollars:'0.4300',no_ask_dollars:'0.5900',rules_primary:'Exact resolution source.'};
const addr='JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c';
const open={address:addr,name:'Devnet SOL',resolved:false,endTs:(now+300000)/1000};
test('USD prices are independent, closed and synthetic combo books never show a current ask',()=>{
 const m=normalize('live',live,now);assert.equal(m.yes,.43);assert.equal(m.no,.59);
 assert.equal(normalize('live',{...live,yes_ask_dollars:'100000'},now).yes,null);
 assert.equal(normalize('live',{...live,mve_collection_ticker:'KXCOMBO'},now),null);
 assert.equal(normalize('live',live,now+400000).yes,null);
});
test('Jupiter unit, provider and legacy handoff separation',()=>{
 const m={marketId:'POLY-000',title:'Market title',provider:'polymarket',status:'open',closeTime:(now+300000)/1000,pricing:{buyYesPriceUsd:315000,buyNoPriceUsd:730000}};
 assert.equal(normalize('jupiter',m,now).yes,.315);
 assert.equal(normalize('jupiter',{...m,provider:'kalshi'},now).venue,null);
 assert.equal(normalize('jupiter',{...m,provider:'bisonfi'},now),null);
});
test('Strict mode and market identity; no cross-source fallback or credentials',async()=>{
 const called=[];
 const read=createReader({scopes:()=>['display'],now:()=>now,fetcher:async u=>{called.push(u);return Response.json({market:live});}});
 await assert.rejects(read('live','../somewhere'),{status:400});
 assert.equal(called.length,0);
 await assert.rejects(read('live','UNKNOWN'),{status:404});
 assert.match(called[0],/external-api.kalshi.com/);
 await assert.rejects(read('devnet',addr),/Unexpected test network/);
 assert.match(called[1],/call-for-wallets.vercel.app/);
});
test('Devnet verified program and collateral; never manufactures prices',async()=>{
 const read=createReader({scopes:()=>['display'],now:()=>now,fetcher:async()=>Response.json({network:'devnet',program:'GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y',collateralMint:'3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ',market:open})});
 const r=await read('devnet',addr);assert.equal(r.markets[0].yes,null);assert.match(r.markets[0].venue,/call-for-wallets/);
});
test('Singleton read, expiry after close, deduped market feed',async()=>{
 let t=now,calls=0;
 const read=createReader({scopes:()=>['display'],now:()=>t,fetcher:async()=>{calls++;return Response.json({markets:[live,live]});}});
 const [a,b]=await Promise.all([read('live',null),read('live',null)]);assert.equal(a.markets.length,1);assert.equal(a,b);assert.equal(calls,1);
 t=now+300001;assert.equal((await read('live',null)).markets.length,0);assert.equal(calls,2);
});
test('Market card model resists markup injection; native standalone and test share same controls',async()=>{
 const v=normalize('live',{...live,title:'</script><script>alert(5)</script>'},now);
 const a=await render({market:v.id},async()=>({mode:'live',observedAt:now,markets:[v]}));
 assert.doesNotMatch(a,/<script>alert\(5\)/);assert.match(a,/id="yes"/);assert.match(a,/id="no"/);
 const b=await render({mode:'devnet',market:addr},async()=>({mode:'devnet',observedAt:now,markets:[normalize('devnet',open,now)]}));
 assert.match(b,/id="yes"/);assert.match(b,/id="no"/);assert.match(b,/test tokens only/i);
});

test('A provider result is not finalized payout without consistent settlement and notional evidence',()=>{
 const m={...live,status:'finalized',result:'yes',notional_value_dollars:'1.0000',settlement_value_dollars:'1.0000',settlement_ts:close,yes_sub_title:'Above 150',no_sub_title:'At or below 150'};
 assert.equal(normalize('live',m,now).result,'yes');
 assert.deepEqual(normalize('live',m,now).outcomeLabels,{yes:'Above 150',no:'At or below 150'});
 assert.deepEqual(normalize('live',{...m,settlement_value_dollars:'0.5000'},now).finalSettlement,{yes:.5,no:.5});
 assert.equal(normalize('live',{...m,settlement_value_dollars:'0.5000'},now).result,null);
 assert.equal(normalize('live',{...m,status:'determined'},now).finalSettlement,null);
 assert.equal(normalize('live',{...m,settlement_value_dollars:undefined},now).result,null);
});
