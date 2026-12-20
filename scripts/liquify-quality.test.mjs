import test from "node:test";
import assert from "node:assert/strict";
import {assessLiquifyComparison,LIQUIFY_QUOTE_MAX_AGE_MS} from "../src/lib/liquify-quality.mjs";
const now=1_800_000_000_000;
const inputMint="So11111111111111111111111111111111111111112";
const outputMint="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const requested={inputMint,outputMint,amount:"10000000"};
const mk=(venue,outAmount,overrides={})=>({venue,inputMint,outputMint,inAmount:requested.amount,
 outAmount,observedAt:new Date(now-2000).toISOString(),cacheAgeMs:500,
 router:"approved quote adapter",priceSource:"provider-response",state:"indicative-quote",...overrides});
const payload=routes=>({schema:"senda.liquify.compare.v2",executionEnabled:false,...requested,routes,rejected:[]});
test("sorts large raw output numbers without precision loss",()=>{
 const r=assessLiquifyComparison(payload([mk("A","9007199254740992"),mk("B","9007199254740993")]),requested,now);
 assert.deepEqual(r.routes.map(x=>x.venue),["B","A"]);assert.equal(r.best.venue,"B");
});
test("excludes stale, future, duplicate, mismatched and bad-cache observations",()=>{
 const r=assessLiquifyComparison(payload([
 mk("ok","20"),
 mk("stale","999",{observedAt:new Date(now-LIQUIFY_QUOTE_MAX_AGE_MS-1).toISOString()}),
 mk("future","999",{observedAt:new Date(now+2001).toISOString()}),
 mk("OK","999"),mk("bad-pair","999",{outputMint:inputMint}),
 mk("bad-amount","999",{inAmount:"1"}),mk("bad-cache","999",{cacheAgeMs:99999}),
 ]),requested,now);
 assert.equal(r.routes.length,1);assert.equal(r.rejected.length,6);
});
test("rejects upstream contract drift; no stale quote becomes best",()=>{
 assert.throws(()=>assessLiquifyComparison({...payload([]),executionEnabled:true},requested,now),/contract mismatch/);
 assert.throws(()=>assessLiquifyComparison({...payload([]),amount:"13"},requested,now),/contract mismatch/);
 assert.throws(()=>assessLiquifyComparison(payload(new Array(13).fill(mk("v","10"))),requested,now),/contract mismatch/);
 const r=assessLiquifyComparison(payload([mk("late","10",{observedAt:"2020-01-01T00:00:00Z"})]),requested,now);
 assert.equal(r.best,null);assert.equal(r.routes.length,0);
 assert.match(r.note,/not.*guaranteed/i);
});
test("bounds error summaries before returning them to the client",()=>{
 const p=payload([]);p.rejected=["unavailable","a".repeat(1000)];
 const r=assessLiquifyComparison(p,requested,now);
 assert.equal(r.rejected[1].length,160);
});
