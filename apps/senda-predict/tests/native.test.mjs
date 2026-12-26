import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {Connection,Keypair,PublicKey,Transaction,SystemProgram} from '@solana/web3.js';
import {AccountLayout,TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync} from '@solana/spl-token';
import {createNative,PROGRAM,MINT,GENESIS,routeAccounts,reconcile} from '../api/native.mjs';
import {createReader} from '../api/markets.mjs';
import {exact,knownMarketIds,mountWallet} from '../client/pm-wallet.mjs';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {PmAmmClient}=require('@pm-amm/sdk');
const clock=Date.parse('2026-12-19T14:55:00Z');
const market=new PublicKey('JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c');
const program=new PublicKey(PROGRAM),mint=new PublicKey(MINT);
const account=Keypair.generate(),wallet=account.publicKey,authority=Keypair.generate().publicKey;
const client=PmAmmClient.readOnly(new Connection('https://api.devnet.solana.com'),program,mint);
const mints=[mint,client.yesMint(market),client.noMint(market)];
const atas=mints.map(m=>getAssociatedTokenAddressSync(m,wallet));
function token(i,amount){
 const b=Buffer.alloc(AccountLayout.span);
 AccountLayout.encode({mint:mints[i],owner:wallet,amount,delegateOption:0,delegate:SystemProgram.programId,state:1,isNativeOption:0,isNative:0n,delegatedAmount:0n,closeAuthorityOption:0,closeAuthority:SystemProgram.programId},b);
 return {data:b,owner:TOKEN_PROGRAM_ID,lamports:2039280,executable:false,rentEpoch:0};
}
const opts=(over={},enabled=()=>true)=>{
 const fixed=n=>new (require('@anchor-lang/core').BN)((BigInt(n)<<48n).toString());
 const decoded={reserveYes:fixed(120000000),reserveNo:fixed(90000000),lZero:fixed(15000000),name:Buffer.from('Will SOL cross the test target?'),authority,collateralMint:mint,startTs:clock/1000-100,endTs:clock/1000+1000,resolved:false,winningSide:0};
 let sent=null;
 const raw=[5000000n,1200000n,0n],buy=[4000000n,2800000n,0n],sell=[5500000n,800000n,0n];
 const conn={
  getGenesisHash:async()=>GENESIS,getProgramAccounts:async(program,config)=>{
   assert.equal(program.toBase58(),PROGRAM);
   assert.deepEqual(config.filters,[{dataSize:443},{memcmp:{offset:48,bytes:MINT}}]);
   assert.deepEqual(config.dataSlice,{offset:176,length:16});
   const time=Buffer.alloc(16);time.writeBigInt64LE(BigInt(decoded.startTs),0);time.writeBigInt64LE(BigInt(decoded.endTs),8);
   return [{pubkey:market,account:{owner:program,data:time}}];
  },getMultipleAccountsInfo:async keys=>keys.map(()=>({owner:program,data:Buffer.alloc(443)})),getAccountInfo:async()=>({owner:program,data:Buffer.alloc(443)}),
  getMultipleAccountsInfoAndContext:async()=>({value:raw.map((v,i)=>token(i,v)),context:{slot:90}}),
  getBalance:async()=>1000000000,getLatestBlockhashAndContext:async()=>({context:{slot:91},value:{blockhash:authority.toBase58(),lastValidBlockHeight:200}}),
  getFeeForMessage:async()=>({value:5000}),getMinimumBalanceForRentExemption:async()=>2039280,
  simulateTransaction:async(v,config)=>{
   assert.equal(config.sigVerify,false);
   assert.equal(config.minContextSlot,91);
   assert.deepEqual(config.accounts.addresses,atas.map(a=>a.toBase58()));
   const msg=Transaction.populate(v.message);
   const instruction=msg.instructions.at(-1).data;
   const direction=instruction[8];
   const claim=instruction.length===16, claimAmount=claim?instruction.readBigUInt64LE(8):0n;
   const result=claim?[raw[0]+claimAmount,raw[1]-claimAmount,raw[2]]:direction===2?sell:buy;
   return {context:{slot:92},value:{err:null,accounts:result.map((v,i)=>({...token(i,v),data:[token(i,v).data.toString('base64'),'base64'],owner:TOKEN_PROGRAM_ID.toBase58()}))}};
  },
  sendRawTransaction:async (buf,opt)=>{
   assert.equal(opt.skipPreflight,false);assert.equal(opt.maxRetries,0);
   sent=Transaction.from(buf);
   // No network is used. Returning a conflicting value must not manufacture a success.
   return 'conflicting-receipt';
  },
  getTransaction:async sig=>{
   if(!sent)return null;
   const post=sent.instructions.at(-1).data[8]===2?sell:buy;
   const map=values=>values.map((v,i)=>({accountIndex:sent.compileMessage().accountKeys.findIndex(k=>k.equals(atas[i])),mint:mints[i].toBase58(),owner:wallet.toBase58(),programId:TOKEN_PROGRAM_ID.toBase58(),uiTokenAmount:{amount:String(v),decimals:6}}));
   return {slot:999,meta:{err:null,fee:5000,preBalances:sent.compileMessage().accountKeys.map(()=>2039280),postBalances:sent.compileMessage().accountKeys.map(()=>2039280),preTokenBalances:map(raw),postTokenBalances:map(post)},transaction:{signatures:[sig],message:sent.compileMessage()}};
  }, ...over
 };
 const sdk={yesMint:client.yesMint,noMint:client.noMint,ix:client.ix,fetchAllMarkets:async()=>[{publicKey:market,account:decoded}],program:{coder:{accounts:{decode:()=>decoded}}}};
 return {native:createNative({connection:conn,client:sdk,clock:()=>clock,enabled}),decoded};
};
const req=(action='usdcToYes',amount='1000000')=>({wallet:wallet.toBase58(),market:market.toBase58(),action,amount});
function sign(q){
 const tx=Transaction.from(Buffer.from(q.transaction,'base64'));tx.sign(account);
 return {quote:q,transaction:tx.serialize().toString('base64')};
}
test('RPC on wrong network refuses even public reads',async()=>{
 const {native}=opts({getGenesisHash:async()=> 'mainnet'});
 await assert.rejects(native('GET','catalog'),{status:503});
});
test('Directory and finalized position are wallet and mint scoped',async()=>{
 const {native}=opts();
 const catalog=await native('GET','catalog');
 assert.equal(catalog.program,PROGRAM);assert.equal(catalog.collateralMint,MINT);
 assert.equal(catalog.markets[0].id,market.toBase58());
 assert.ok(catalog.markets[0].mark>0&&catalog.markets[0].mark<1);
 const p=await native('GET','position',req());
 assert.deepEqual(p.balances,['5000000','1200000','0']);assert.equal(p.slot,90);
});
test('SDK buy review has min output, blocks changed terms, and verifies wallet token deltas after finality',async()=>{
 const {native}=opts();
 const q=await native('POST','quote',{},req());
 assert.equal(q.expected,'1600000');assert.equal(q.balanceSlot,90);assert.equal(q.simulationSlot,92);assert.equal(q.minimum,'1584000');
 assert.equal(q.sourceMint,MINT);assert.equal(q.destinationMint,mints[1].toBase58());
 assert.ok(exact(q,req().wallet,req().market,q.minimum,q.amount,q.action,authority.toBase58()));
 assert.throws(()=>exact({...q,minimum:'1'},req().wallet,req().market,'1',q.amount,q.action,authority.toBase58()),/minimum/);
 const signed=sign(q);
 await assert.rejects(native('POST','submit',{}, {...signed,quote:{...q,minimum:'100000'}}),{status:400});
 const s=await native('POST','submit',{},signed);
 assert.equal(s.status,'unverified');
 const a=await native('POST','receipt',{}, {...req(),signature:s.signature,minimum:q.minimum});
 assert.equal(a.status,'finalized');assert.deepEqual(a.delta,['-1000000','1600000','0']);assert.equal(a.slot,999);
 await assert.rejects(native('POST','receipt',{}, {...req('usdcToNo'),signature:s.signature,minimum:q.minimum}),{status:409});
});
test('Sell uses exact requested quantity; every receipt must reconcile both sides',async()=>{
 const {native}=opts();const order=req('yesToUsdc','400000');
 const q=await native('POST','quote',{},order);
 assert.equal(q.expected,'500000');assert.equal(q.minimum,'495000');
 assert.equal(q.sourceMint,mints[1].toBase58());assert.equal(q.destinationMint,MINT);
 const s=await native('POST','submit',{},sign(q));
 const a=await native('POST','receipt',{}, {...order,signature:s.signature,minimum:q.minimum});
 assert.deepEqual(a.delta,['500000','-400000','0']);
 assert.equal(reconcile([0n,10n,0n],[5n,7n,1n],1,0,3n,4n),null);
 assert.equal(routeAccounts('claim',null),null);
});
test('A signature-only error is not an exact-order failure or retry signal',async()=>{
 for(const confirmationStatus of ['processed','confirmed','finalized']){
  const {native}=opts({getSignatureStatuses:async()=>({value:[{slot:92,err:{InstructionError:[0,'Custom']},confirmationStatus}]}),
   getBlockHeight:async()=>{throw Error('known signature cannot expire based on absent status');}});
  const r=await native('POST','receipt',{}, {...req(),signature:'1'.repeat(88),minimum:'1000000',lastValidBlockHeight:200,blockhash:authority.toBase58()});
  assert.equal(r.status,'pending');
 }
});
test('Failed simulation and unresolved claim cannot become signable orders',async()=>{
 const {native}=opts({simulateTransaction:async()=>({value:{err:{InstructionError:true}}})});
 await assert.rejects(native('POST','quote',{},req()),{status:409});
 await assert.rejects(native('POST','quote',{},req('claim')),{status:409});
});
test('Native directory retains exact resolved market but never synthesizes quotes',async()=>{
 const {native,decoded}=opts();decoded.resolved=true;
 const read=createReader({now:()=>clock,scopes:()=>['display'],nativeReader:id=>native('GET',id?'market':'catalog',id?{market:id}:{})});
 const out=await read('devnet',market.toBase58());
 assert.equal(out.markets[0].marketStatus,'resolved');
 assert.equal(out.markets[0].result,'yes');
 assert.equal(out.markets[0].yes,null);
 assert.equal(out.markets[0].capability,'devnet-wallet');
});
test('A finalized older holding outside browse remains discoverable and claimable by market address',async()=>{
 const queried=[];
 const tokenMint=mints[1];
 const {native,decoded}=opts({
  getProgramAccounts:async()=>[],
  getAccountInfo:async key=>{queried.push(key.toBase58());return {owner:program,data:Buffer.alloc(443)};},
  getParsedTokenAccountsByOwner:async()=>({context:{slot:123},value:[{
   pubkey:atas[1],account:{data:{parsed:{info:{owner:wallet.toBase58(),mint:tokenMint.toBase58(),tokenAmount:{amount:'1200000'}}}}}
  }]})
 });
 decoded.resolved=true;decoded.endTs=clock/1000-1;
 const generic=await native('GET','portfolio',req());
 assert.deepEqual(generic.positions,[]);
 const id=market.toBase58(), unrelated=Keypair.generate().publicKey.toBase58();
 const recovered=await native('GET','portfolio',{wallet:req().wallet,markets:[id,unrelated,id].join(',')});
 assert.equal(recovered.slot,123);assert.equal(recovered.positions.length,1);
 assert.equal(recovered.positions[0].market.id,id);assert.equal(recovered.positions[0].market.winning,'yes');
 assert.equal(recovered.positions[0].yes,'1200000');
 assert.deepEqual(queried,[id]);
 const fresh=await native('GET','position',req());
 assert.equal(fresh.market.resolved,true);assert.equal(fresh.balances[1],'1200000');
 await assert.rejects(native('GET','portfolio',{...req(),markets:'.'}),{status:400});
});
test('Receipts and pending records recover only canonical market addresses scoped to the wallet',()=>{
 const who=wallet.toBase58(),id=market.toBase58(),other=authority.toBase58(),sig='A'.repeat(88);
 const data=new Map([
  ['senda-pmamm-devnet:'+who+':'+other,JSON.stringify({wallet:who,market:other,signature:sig,status:'pending'})],
  ['senda-pmamm-receipts:'+who,JSON.stringify([{wallet:who,market:id,signature:sig,status:'finalized'},{wallet:other,market:Keypair.generate().publicKey.toBase58(),signature:sig,status:'finalized'}])]
 ]);
 const storage={length:data.size,key:i=>[...data.keys()][i],getItem:k=>data.get(k)};
 assert.deepEqual(knownMarketIds(storage,who),[other,id]);
 assert.deepEqual(knownMarketIds(storage,who,id),[id,other]);
 assert.deepEqual(knownMarketIds(storage,other),[]);
});


test('An unsigned review refuses simulations with stale or missing context slots',async()=>{
 const noAccount={value:{err:null,accounts:[null,null,null]}};
 for(const invalid of [noAccount,{...noAccount,context:{slot:90}}]){
  const {native}=opts({simulateTransaction:async()=>invalid,sendRawTransaction:async()=>assert.fail('No broadcast')});
  await assert.rejects(native('POST','quote',{},req()),/fresh Devnet snapshot/);
 }
});
test('Unsigned claim review proves exact 1:1 wallet delta and preserves test collateral',async()=>{
 const {native,decoded}=opts({sendRawTransaction:async()=>assert.fail('No broadcast')});
 decoded.resolved=true;
 const q=await native('POST','quote',{},req('claim','100000'));
 assert.equal(q.expected,'100000');assert.equal(q.minimum,'100000');
 assert.equal(q.sourceMint,mints[1].toBase58());assert.equal(q.destinationMint,MINT);
 const tx=Transaction.from(Buffer.from(q.transaction,'base64'));
 assert.equal(tx.signature,null);
});

test('Mounted wallet reviews exact size and recovers a matching Devnet receipt without sign or submit',async t=>{
 const {native}=opts({sendRawTransaction:async()=>assert.fail('No broadcast')});
 const source=await readFile(new URL('../public/shell.html',import.meta.url),'utf8');
 class FakeNode{
  constructor(){this.value='';this.textContent='';this.hidden=false;this.disabled=false;this.children=[];this.listeners=new Map();}
  addEventListener(type,fn){this.listeners.set(type,fn);}
  replaceChildren(){this.children=[];}
  append(...items){this.children.push(...items);}
  closest(){return this.label??={hidden:false};}
 }
 const nodes=new Map([...source.matchAll(/ id="([\w-]+)"/g)].map(([,id])=>[id,new FakeNode()]));
 const lookup=id=>{const node=nodes.get(id);assert.ok(node,'server shell missing '+id);return node;};
 const pcts=['25','50','100'].map(nativeSize=>Object.assign(new FakeNode(),{dataset:{nativeSize}}));
 const action=lookup('native-action'),side=lookup('native-side'),size=lookup('native-size');
 action.value='buy';side.value='yes';
 let now=clock,calls=[],tick,changeAccount,finishLookup,receiptMode='expired';
 const cache=new Map(),recoverySig='A'.repeat(88),staleSig='B'.repeat(88);
 const receipt=signature=>Response.json({network:'devnet',status:'finalized',wallet:wallet.toBase58(),market:market.toBase58(),
  signature,slot:201,action:'usdcToYes',received:'1600000',amount:'1000000',minimum:'1584000'});
 Object.defineProperties(globalThis,{
  document:{configurable:true,value:{getElementById:lookup,createElement:()=>new FakeNode(),
   querySelectorAll:s=>s==='[data-native-size]'?pcts:[action,side,size,lookup('native-connect'),...pcts]}},
  location:{configurable:true,value:{origin:'https://fixture.test'}},
  localStorage:{configurable:true,value:{get length(){return cache.size;},getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),key:i=>[...cache.keys()][i]??null}},
  window:{configurable:true,value:{phantom:{solana:{isPhantom:true,publicKey:wallet,connect:async()=>({publicKey:wallet}),
   on:(event,fn)=>{if(event==='accountChanged')changeAccount=fn;},signTransaction:async()=>assert.fail('No signing')}}}}
 });
 t.after(()=>{for(const k of ['window','document','location','localStorage'])delete globalThis[k];});
 t.mock.method(Date,'now',()=>now);
 t.mock.method(globalThis,'setInterval',fn=>{tick=fn;return 0;});
 t.mock.method(globalThis,'fetch',async(u,init)=>{
  assert.equal(u.origin,'https://fixture.test');
  const {op,...query}=Object.fromEntries(u.searchParams);calls.push(op);
  assert.ok(['position','portfolio','quote','recoverReceipt','receipt'].includes(op),'No broadcast or wallet mutation');
  if(op==='receipt'){
   const b=JSON.parse(init.body);
   if(receiptMode==='expired')return Response.json({network:'devnet',signature:b.signature,status:'expired'});
   return Response.json({network:'devnet',status:'finalized',wallet:b.wallet,market:b.market,
    signature:b.signature,slot:301,action:b.action,amount:receiptMode==='wrong-size'?'3000000':b.amount,
    minimum:b.minimum,received:'1600000'});
  }
  if(op==='recoverReceipt'){
   const body=JSON.parse(init.body);
   assert.deepEqual(body,{wallet:wallet.toBase58(),market:market.toBase58(),signature:body.signature});
   if(body.signature===staleSig)return new Promise(resolve=>{finishLookup=()=>resolve(receipt(staleSig));});
   assert.equal(body.signature,recoverySig);
   return receipt(recoverySig);
  }
  try{return Response.json(await native(init.method||'GET',op,query,init.body?JSON.parse(init.body):undefined));}
  catch(err){return Response.json({error:err.message},{status:err.status||500});}
 });
 const mounted=mountWallet();
 mounted.market({id:market.toBase58()});
 await lookup('native-connect').listeners.get('click')();
 await new Promise(resolve=>setImmediate(resolve));
 size.value='6.00';size.listeners.get('input')();
 assert.equal(lookup('native-quote').disabled,true);
 assert.match(lookup('native-size-hint').textContent,/exceeds/);
 size.value='1.00';size.listeners.get('input')();
 assert.equal(lookup('native-quote').disabled,false);
 await lookup('native-quote').listeners.get('click')();
 assert.equal(lookup('native-review').hidden,false);
 assert.equal(lookup('native-review-output').textContent,'1.6 YES');
 assert.equal(lookup('native-review-win-net').textContent,'Net +0.6 mUSDC before SOL charges');
 assert.equal(lookup('native-review-loss-net').textContent,'Net −1 mUSDC before SOL charges');
 assert.match(lookup('native-review-evidence').textContent,/Devnet slot 92/);
 assert.equal(lookup('native-confirm').disabled,false);
 assert.equal(calls.filter(x=>x==='quote').length,1);
 size.value='1.01';size.listeners.get('input')();
 assert.equal(lookup('native-review').hidden,true);
 assert.equal(lookup('native-review-output').textContent,'');
 assert.equal(lookup('native-confirm').disabled,true);
 size.value='1.00';size.listeners.get('input')();
 await lookup('native-quote').listeners.get('click')();
 assert.equal(lookup('native-confirm').disabled,false);
 now=clock+30_001;tick();
 assert.equal(lookup('native-review').hidden,true);
 assert.equal(lookup('native-review-win').textContent,'');
 assert.equal(lookup('native-confirm').disabled,true);
 assert.match(lookup('native-status').textContent,/expired/);
 assert.equal(calls.filter(x=>x==='quote').length,2);
 const signature=lookup('native-receipt-signature'),form=lookup('native-receipt-recovery');
 const submit=()=>form.listeners.get('submit')({preventDefault(){}});
 signature.value='https://explorer.solana.com/tx/'+recoverySig;
 await submit();
 assert.equal(calls.filter(x=>x==='recoverReceipt').length,0);
 signature.value=recoverySig;
 await submit();
 assert.match(lookup('native-receipt-recovery-result').textContent,/Verified exact Devnet receipt/);
 const key='senda-pmamm-receipts:'+wallet.toBase58();
 assert.deepEqual(JSON.parse(cache.get(key)).map(x=>x.signature),[recoverySig]);
 signature.value=staleSig;
 const stale=submit();
 changeAccount(authority);
 changeAccount(wallet);
 finishLookup();
 await stale;
 assert.equal(lookup('native-receipt-recovery-result').textContent,'');
 assert.deepEqual(JSON.parse(cache.get(key)).map(x=>x.signature),[recoverySig]);
 assert.equal(cache.has('senda-pmamm-receipts:'+authority.toBase58()),false);
 const pendingKey='senda-pmamm-devnet:'+wallet.toBase58()+':'+market.toBase58();
 const pendingSig='C'.repeat(88);
 cache.set(pendingKey,JSON.stringify({wallet:wallet.toBase58(),market:market.toBase58(),signature:pendingSig,
  status:'expired',action:'usdcToYes',amount:'1000000',minimum:'1584000'}));
 assert.ok(knownMarketIds(localStorage,wallet.toBase58()).includes(market.toBase58()));
 const reopened=mountWallet();reopened.market({id:market.toBase58()});
 await lookup('native-connect').listeners.get('click')();
 assert.match(lookup('native-history').children[0].href,new RegExp(recoverySig+'\\?cluster=devnet$'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(lookup('native-check').disabled,false);
 const check=()=>lookup('native-check').listeners.get('click')();
 await check();
 assert.equal(lookup('native-quote').disabled,true);
 assert.match(lookup('native-status').textContent,/not proof of failure/);
 receiptMode='wrong-size';await check();
 assert.equal(lookup('native-check').disabled,false);
 assert.equal(lookup('native-quote').disabled,true);
 assert.equal(JSON.parse(cache.get(pendingKey)).status,'expired');
 receiptMode='finalized';await check();
 assert.equal(JSON.parse(cache.get(pendingKey)).status,'finalized');
 assert.equal(lookup('native-check').disabled,true);
 assert.equal(lookup('native-quote').disabled,false);
});


test('A claim simulation with mismatched 1:1 output is not reviewed',async()=>{
 const {native,decoded}=opts({
  sendRawTransaction:async()=>assert.fail('No broadcast'),
  simulateTransaction:async()=>({context:{slot:92},value:{err:null,
   accounts:[5_100_001n,1_100_000n,0n].map((v,i)=>({...token(i,v),data:[token(i,v).data.toString('base64'),'base64'],owner:TOKEN_PROGRAM_ID.toBase58()}))
  }})
 });
 decoded.resolved=true;
 await assert.rejects(native('POST','quote',{},req('claim','100000')),/one collateral unit/);
});

test('New-browser recovery rebuilds a finalized SDK wire message from the exact signature with writes disabled',async()=>{
 const signature='A'.repeat(88);
 const walletId=wallet.toBase58(),marketId=market.toBase58(),request={wallet:walletId,market:marketId,signature};
 let finalized,allowWrite=true,txReads=0;
 const {native}=opts({
  getTransaction:async (id,config)=>{
   assert.equal(id,signature);assert.equal(config.commitment,'finalized');txReads++;
   return finalized;
  },
  sendRawTransaction:async()=>assert.fail('No submission during recovery')
 },()=>allowWrite);
 const q=await native('POST','quote',{},req());
 const tx=Transaction.from(Buffer.from(q.transaction,'base64'));
 assert.equal(tx.signature,null);
 const message=tx.compileMessage();
 const map=units=>units.map((v,i)=>({
  accountIndex:message.accountKeys.findIndex(k=>k.equals(atas[i])),mint:mints[i].toBase58(),owner:walletId,programId:TOKEN_PROGRAM_ID.toBase58(),uiTokenAmount:{amount:String(v),decimals:6}
 }));
 finalized={slot:166,transaction:{message,signatures:[signature]},meta:{
  fee:5000,err:null,preBalances:message.accountKeys.map(()=>2039280),postBalances:message.accountKeys.map(()=>2039280),preTokenBalances:map([5000000,1200000,0]),postTokenBalances:map([4000000,2800000,0])
 }};
 allowWrite=false;
 const out=await native('POST','recoverReceipt',{},request);
 assert.deepEqual({status:out.status,wallet:out.wallet,market:out.market,signature:out.signature,slot:out.slot,
  action:out.action,amount:out.amount,minimum:out.minimum,received:out.received},
  {status:'finalized',wallet:walletId,market:marketId,signature,slot:166,action:'usdcToYes',amount:'1000000',minimum:'1584000',received:'1600000'});
 await assert.rejects(native('POST','recoverReceipt',{}, {...request,wallet:authority.toBase58()}),{status:409});
 await assert.rejects(native('POST','recoverReceipt',{}, {...request,market:authority.toBase58()}),{status:409});
 await assert.rejects(native('POST','recoverReceipt',{}, {...request,amount:'1'}),{status:400});
 assert.equal(txReads,3);
 await assert.rejects(native('POST','quote',{},req()),{status:403});
 finalized={...finalized,transaction:{...finalized.transaction,signatures:['B'.repeat(88)]}};
 await assert.rejects(native('POST','recoverReceipt',{},request),{status:409});
 finalized={...finalized,transaction:{message,signatures:[signature]},
  meta:{...finalized.meta,postTokenBalances:map([4000000,2200000,0])}};
 assert.equal((await native('POST','recoverReceipt',{},request)).status,'unverified');
 finalized={...finalized,meta:{...finalized.meta,postTokenBalances:[...map([4000000,2800000,0]),...map([4000000,2800000,0]).slice(0,1)]}};
 await assert.rejects(native('POST','recoverReceipt',{},request),/Ambiguous receipt token balances/);
 finalized=null;
 const missing=await native('POST','recoverReceipt',{},request);
 assert.deepEqual(missing,{network:'devnet',status:'pending',signature});
});

test('Recovery refuses missing or malformed status metadata and preserves an unknown signature',async()=>{
 const signature='D'.repeat(88),request={wallet:wallet.toBase58(),market:market.toBase58(),signature};
 let evidence,allowWrite=true;
 const {native}=opts({getTransaction:async()=>evidence,sendRawTransaction:async()=>assert.fail('No broadcast')},()=>allowWrite);
 const quote=await native('POST','quote',{},req());
 const tx=Transaction.from(Buffer.from(quote.transaction,'base64'));
 assert.equal(tx.signature,null);
 const message=tx.compileMessage();
 const map=units=>units.map((v,i)=>({accountIndex:message.accountKeys.findIndex(k=>k.equals(atas[i])),
  mint:mints[i].toBase58(),owner:request.wallet,programId:TOKEN_PROGRAM_ID.toBase58(),uiTokenAmount:{amount:String(v),decimals:6}}));
 const meta={err:null,fee:5000,preBalances:message.accountKeys.map(()=>2039280),postBalances:message.accountKeys.map(()=>2039280),
  preTokenBalances:map([5000000,1200000,0]),postTokenBalances:map([4000000,2800000,0])};
 evidence={slot:302,transaction:{message,signatures:[signature]},meta};
 allowWrite=false;
 assert.equal((await native('POST','recoverReceipt',{},request)).status,'finalized');
 for(const invalid of [undefined,false,0,'',{},[]]){
  evidence={...evidence,meta:{...meta,err:invalid}};
  assert.equal((await native('POST','recoverReceipt',{},request)).status,'unverified');
 }
 const absent={...meta};delete absent.err;
 evidence={...evidence,meta:absent};
 assert.equal((await native('POST','recoverReceipt',{},request)).status,'unverified');
 evidence={...evidence,meta:{...meta,err:'AccountNotFound'}};
 assert.equal((await native('POST','recoverReceipt',{},request)).status,'failed');
 evidence=null;
 assert.equal((await native('POST','receipt',{}, {...request,action:quote.action,amount:quote.amount,minimum:quote.minimum,lastValidBlockHeight:1,blockhash:quote.blockhash})).status,'pending');
});
