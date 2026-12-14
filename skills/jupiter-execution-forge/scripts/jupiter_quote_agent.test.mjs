import test from 'node:test';
import assert from 'node:assert/strict';
import {queryJupiterQuote,validateResearchRequest,validateResearchResponse} from './jupiter_quote_agent.mjs';
const a='So11111111111111111111111111111111111111112';
const b='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const input={inputMint:a,outputMint:b,amount:'10000000'};
const fakeKey='not-a-real-key-for-offline-unit-test';
const fakeFetch=(body,status=200)=>async(url,opts)=>{
 assert.ok(url.startsWith('https://api.jup.ag/swap/v2/order?'));
 assert.ok(!url.includes('taker='));
 assert.equal(opts.method,'GET');
 return {ok:status===200,status,text:async()=>JSON.stringify(body)};
};

test('read-only agent uses exact live provider response without inventing a fill',async()=>{
 const answer=await queryJupiterQuote(input,{apiKey:fakeKey,fetchFn:fakeFetch({outAmount:'123456789012345',inAmount:input.amount,router:'metis',feeBps:0}),now:1800000000000});
 assert.equal(answer.outputRaw,'123456789012345');
 assert.equal(answer.canSign,false);assert.equal(answer.canExecute,false);
 assert.equal(answer.signature,null);assert.equal(answer.minimumReceivedRaw,null);
});
test('malformed inputs and impossible amounts are rejected before API calls',()=>{
 assert.throws(()=>validateResearchRequest({...input,inputMint:b}),/INVALID_REQUEST/);
 assert.throws(()=>validateResearchRequest({...input,amount:'18446744073709551616'}),/INVALID_REQUEST/);
});
test('unexpected executable transaction and mismatched amounts are rejected',()=>{
 assert.throws(()=>validateResearchResponse({outAmount:'123',transaction:'signed-by-someone'},input),/REJECTED/);
 assert.throws(()=>validateResearchResponse({outAmount:'123',inAmount:'1'},input),/REJECTED/);
});
test('provider 429 cannot fall back to fictitious liquidity',async()=>{
 await assert.rejects(()=>queryJupiterQuote(input,{apiKey:fakeKey,fetchFn:fakeFetch({},429)}),/RATE_LIMITED/);
});
