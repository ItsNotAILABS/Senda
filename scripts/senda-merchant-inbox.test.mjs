import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openMerchantInbox,catchUp} from '../services/senda-gateway/examples/merchant-inbox.mjs';
const e=n=>({eventId:String(n),type:'invoice.reconciled',network:'solana-mainnet',asset:'USDC',invoiceId:'order-000'+n,signature:String(n+1).repeat(64),cents:100});
const page=(items,cursor,more=false)=>({items,nextCursor:String(cursor),mayHaveMore:more,financialExecution:false});
test('durable catch-up and restart, stale cursor and tenant mismatch',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'senda-inbox-')),path=join(dir,'inbox.sqlite');
 let db=openMerchantInbox(path,'merchant-test');
 try{
  const client={paymentEvents:async({after})=>after==='0'?page([e(1)],1,true):page([e(2)],2)};
  assert.deepEqual(await catchUp(db,client),{received:2,cursor:'2',caughtUp:true});
  db.close();db=openMerchantInbox(path,'merchant-test');
  assert.equal(db.count(),2);assert.equal(db.cursor(),'2');
  assert.throws(()=>db.ingest('0',page([e(1)],1)),/CURSOR_CHANGED/);
  assert.throws(()=>openMerchantInbox(path,'other'),/TENANT_MISMATCH/);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
test('atomic rollback when a duplicate signature occurs within a page',()=>{
 const db=openMerchantInbox(':memory:','merchant-test');
 try{
  const one=e(1),two={...e(2),signature:one.signature};
  assert.throws(()=>db.ingest('0',page([one,two],2)));
  assert.equal(db.count(),0);assert.equal(db.cursor(),'0');
  assert.throws(()=>db.ingest('0',page([e(2)],2)),/INVALID_EVENT/);
  assert.equal(db.ingest('0',page([one],1)).cursor,'1');
 }finally{db.close();}
});
