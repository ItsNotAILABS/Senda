import test from 'node:test';
import assert from 'node:assert/strict';
import {financeService} from '../services/senda-gateway/finance-provider.mjs';
import {calculate} from '../services/senda-gateway/finance-contract.mjs';
const input={amountCents:10000,feeBps:100,fixedCents:30};
const env={SENDA_FINANCE_ENABLED:'true',SENDA_FINANCE_ORIGIN:'https://finance.example'};
test('fixed origin, exact response verification and no financial execution',async()=>{
 const r=await financeService('fee',input,{env,request:async(url,opts)=>{
  assert.equal(url.href,'https://finance.example/api/tools/fee/run');assert.deepEqual(JSON.parse(opts.body),input);
  return Response.json({result:calculate('fee',input)});
 }});
 assert.equal(r.result.netCents,'9870');assert.equal(r.financialExecution,false);
});
test('rejects unavailable, invalid input, unsafe origin and incorrect arithmetic',async()=>{
 const never=async()=>{throw Error('unexpected request');};
 await assert.rejects(financeService('fee',input,{env:{},request:never}),/NOT_CONFIGURED/);
 await assert.rejects(financeService('fee',{...input,extra:true},{env,request:never}),/Invalid fields/);
 await assert.rejects(financeService('fee',input,{env:{...env,SENDA_FINANCE_ORIGIN:'http://evil.example'},request:never}),/ORIGIN_INVALID/);
 await assert.rejects(financeService('fee',input,{env,request:async()=>Response.json({result:{grossCents:'10000',feeCents:'0',netCents:'10000'}})}),/MISMATCH/);
 await assert.rejects(financeService('fee',input,{env,request:async()=>new Response('x'.repeat(4097))}),/TOO_LARGE/);
});
