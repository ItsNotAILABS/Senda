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


test('reconciliation uses immutable stored terms and only writes matching finalized evidence',async()=>{
 const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
 const encode=b=>{let n=BigInt('0x'+b.toString('hex')),s='';while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const v of b){if(v!==0)break;s='1'+s;}return s;};
 const key=n=>encode(Buffer.alloc(32,n)),sig=encode(Buffer.alloc(64,7));
 const mint='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
 const row={invoiceId:args.invoiceId,recipient:key(6),reference:key(8),cents:100,signature:null};
 const data=Buffer.alloc(10);data[0]=12;data.writeBigUInt64LE(1000000n,1);data[9]=6;
 const tx={slot:42,transaction:{signatures:[sig],message:{accountKeys:[key(1),key(2),key(3),mint,'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',row.reference],header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:3},instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:encode(data)}]}},meta:{err:null,preTokenBalances:[{accountIndex:2,owner:row.recipient,mint,uiTokenAmount:{amount:'10',decimals:6}}],postTokenBalances:[{accountIndex:2,owner:row.recipient,mint,uiTokenAmount:{amount:'1000010',decimals:6}}]}};
 let writes=0;
 const query=async(_,p)=>{
  if(p[1]==='reconcile-read')return [{invoice:row}];
  assert.deepEqual(p.slice(1),['reconcile',row.invoiceId,row.recipient,row.cents,row.reference,sig,'42']);writes++;
  return [{invoice:{...row,signature:sig,slot:'42'}}];
 };
 const request=async(_,o)=>{
  const q=JSON.parse(o.body);
  if(q.method==='getTransaction')assert.deepEqual(q.params,[sig,{encoding:'json',commitment:'finalized',maxSupportedTransactionVersion: 2}]);
  return Response.json({jsonrpc:'2.0',id:q.id,result:q.method==='getGenesisHash'?'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':tx});
 };
 const options={env:{...env,SENDA_FINTECH_SOLANA_RPC:'https://rpc.example'},principal:principal('invoices:reconcile'),query,request};
 const input={invoiceId:row.invoiceId,signature:sig};
 tx.meta.postTokenBalances[0].uiTokenAmount.amount='1000009';
 const mismatch=await merchant('payments.invoice.reconcile',input,options);
 assert.equal(mismatch.verification,'terms-not-matched');assert.equal(writes,0);
 tx.meta.postTokenBalances[0].uiTokenAmount.amount='1000010';
 const paid=await merchant('payments.invoice.reconcile',input,options);
 assert.equal(paid.status,'reconciled');assert.equal(paid.uri,null);assert.equal(writes,1);
 await assert.rejects(merchant('payments.invoice.reconcile',input,{...options,request:async()=>{throw Error('offline');}}),e=>e.code==='CHAIN_EVIDENCE_UNAVAILABLE');
 assert.equal(writes,1);
});
