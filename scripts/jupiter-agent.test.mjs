import test from "node:test";import assert from "node:assert/strict";
import {planJupiterAction} from "../src/lib/jupiter-agent.mjs";
const now=1800000000000,mintA="So11111111111111111111111111111111111111112",
mintB="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const route=(venue,outAmount,age=1000)=>({venue,outAmount,inputMint:mintA,outputMint:mintB,
 inAmount:"10000000",observedAt:new Date(now-age).toISOString(),state:"indicative-quote",cacheAgeMs:100,router:"metis"});
const cmp=routes=>({schema:"senda.liquify.compare.v2",executionEnabled:false,inputMint:mintA,outputMint:mintB,amount:"10000000",routes});
test("research never generates permission to execute",()=>{
 const p=planJupiterAction(cmp([route("Jupiter","9007199254740993"),route("Other","9007199254740992")]),{slippageBps:50},now);
 assert.equal(p.decision,"REQUOTE_REQUIRED");assert.equal(p.proposedRoute.venue,"Jupiter");
 assert.equal(p.executionAuthorized,false);assert.equal(p.action,"do-not-sign");
});
test("stale liquidity and malformed quotes do not become proposals",()=>{
 const p=planJupiterAction(cmp([route("Old","99999",16000),route("Invalid","not-a-number")]),{},now);
 assert.equal(p.decision,"NO_FRESH_LIQUIDITY");assert.equal(p.proposedRoute,null);
});
test("bad slippage and enabled execution in provider result are rejected",()=>{
 assert.throws(()=>planJupiterAction(cmp([]),{slippageBps:200},now),/INVALID/);
 assert.throws(()=>planJupiterAction({...cmp([]),executionEnabled:true},{},now),/INVALID/);
});
