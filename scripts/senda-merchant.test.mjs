import test from 'node:test';
import assert from 'node:assert/strict';
import {merchant} from '../services/senda-gateway/merchant.mjs';
import {decode58} from '../services/senda-gateway/fintech.mjs';
const args={invoiceId:'order-12345',recipient:'11111111111111111111111111111111',cents:100};
const env={SENDA_MERCHANT_ENABLED:'true'};
const principal=scope=>({scope,keyHash:'a'.repeat(64)});
const signature='1'.repeat(64);
test('create binds server-generated reference and returns unsigned link',async()=>{
 const r=await merchant('payments.invoice.create',args,{env,principal:principal('invoices:write'),query:async(sql,p)=>{
  assert.match(sql,/senda_merchant_invoice/);assert.equal(p[0],'a'.repeat(64));assert.equal(p[1],'create');
  assert.equal(decode58(p[5],32).length,32);return [{invoice:{...args,reference:p[5],signature:null}}];
 }});
 assert.equal(r.status,'awaiting-payment');assert.equal(r.financialExecution,false);assert.match(r.uri,/reference=/);
});
test('scope, disabled service, invalid args and SQL conflict fail closed',async()=>{
 const query=async()=>{throw Error('must not call');};
 await assert.rejects(merchant('payments.invoice.create',args,{env,principal:principal('invoices:read'),query}),e=>e.status===403);
 await assert.rejects(merchant('payments.invoice.create',args,{env:{},principal:principal('invoices:write'),query}),e=>e.status===503);
 await assert.rejects(merchant('payments.invoice.create',{...args,cents:0},{env,principal:principal('invoices:write'),query}),e=>e.status===400);
 await assert.rejects(merchant('payments.invoice.create',args,{env,principal:principal('invoices:write'),query:async()=>{throw Object.assign(Error('unique'),{code:'23505'});}}),e=>e.status===409);
});
test('recovery returns stored receipt without RPC or new mutation',async()=>{
 const row={...args,reference:'So11111111111111111111111111111111111111112',signature,slot:'42'};
 let calls=0;
 const options={env,principal:principal('invoices:reconcile'),query:async(_,p)=>{calls++;assert.equal(p[1],'reconcile-read');return [{invoice:row}];},request:async()=>{throw Error('must not fetch');}};
 const r=await merchant('payments.invoice.reconcile',{invoiceId:args.invoiceId,signature},options);
 assert.equal(r.status,'reconciled');assert.equal(calls,1);
 await assert.rejects(merchant('payments.invoice.reconcile',{invoiceId:args.invoiceId,signature:'2'+signature.slice(1)},options),e=>[400,409].includes(e.status));
});
