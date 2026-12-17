import test from 'node:test';
import assert from 'node:assert/strict';
import {merchantHistory} from '../services/senda-gateway/merchant-history.mjs';
const env={SENDA_MERCHANT_ENABLED:'true'};
const principal={scope:'invoices:events',keyHash:'a'.repeat(64)};
const event=n=>({eventId:String(n),type:'invoice.reconciled'});
test('tenant credential, bigint cursor and replayable pages',async()=>{
 const query=async(sql,args)=>{assert.match(sql,/senda_merchant_history/);assert.deepEqual(args,[principal.keyHash,'events','9007199254740992',2]);return [{items:[event('9007199254740993'),event('9007199254740994')]}];};
 const r=await merchantHistory('payments.events.list',{after:'9007199254740992',limit:2},{env,principal,query});
 assert.equal(r.nextCursor,'9007199254740994');assert.equal(r.mayHaveMore,true);assert.equal(r.financialExecution,false);
});
test('empty page preserves cursor; reject gaps, scope and tenant override',async()=>{
 const opts={env,principal,query:async()=>[{items:[]}]};
 assert.equal((await merchantHistory('payments.events.list',{after:'12'},opts)).nextCursor,'12');
 await assert.rejects(merchantHistory('payments.events.list',{after:'12'},{...opts,query:async()=>[{items:[event(14)]}]}),e=>e.status===503);
 await assert.rejects(merchantHistory('payments.events.list',{tenantId:'other'},opts),e=>e.status===400);
 await assert.rejects(merchantHistory('payments.events.list',{after:'9223372036854775808'},opts),e=>e.status===400);
 await assert.rejects(merchantHistory('payments.events.list',{}, {...opts,principal:{...principal,scope:'invoices:read'}}),e=>e.status===403);
});
test('invoice history pagination requires ordered ASCII ids',async()=>{
 const options={env,principal:{...principal,scope:'invoices:read'},query:async()=>[{items:[{invoiceId:'order-0001'},{invoiceId:'order-0002'}]}]};
 assert.equal((await merchantHistory('payments.invoice.list',{},options)).nextCursor,'order-0002');
 await assert.rejects(merchantHistory('payments.invoice.list',{after:'order-0002'},options),e=>e.status===503);
});
