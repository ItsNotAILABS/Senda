import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {Connection,Keypair,PublicKey,Transaction,SystemProgram} from '@solana/web3.js';
import {AccountLayout,TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync} from '@solana/spl-token';
import {createNative,PROGRAM,MINT,GENESIS,routeAccounts,reconcile} from '../api/native.mjs';
import {createReader} from '../api/markets.mjs';
import {exact,knownMarketIds} from '../client/pm-wallet.mjs';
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
const opts=(over={})=>{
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
   const direction=msg.instructions.at(-1).data[8];
   return {value:{err:null,accounts:(direction===2?sell:buy).map((v,i)=>({...token(i,v),data:[token(i,v).data.toString('base64'),'base64'],owner:TOKEN_PROGRAM_ID.toBase58()}))}};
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
   const map=values=>values.map((v,i)=>({accountIndex:sent.compileMessage().accountKeys.findIndex(k=>k.equals(atas[i])),mint:mints[i].toBase58(),owner:wallet.toBase58(),uiTokenAmount:{amount:String(v)}}));
   return {slot:999,meta:{err:null,fee:5000,preTokenBalances:map(raw),postTokenBalances:map(post)},transaction:{signatures:[sig],message:sent.compileMessage()}};
  }, ...over
 };
 const sdk={yesMint:client.yesMint,noMint:client.noMint,ix:client.ix,fetchAllMarkets:async()=>[{publicKey:market,account:decoded}],program:{coder:{accounts:{decode:()=>decoded}}}};
 return {native:createNative({connection:conn,client:sdk,clock:()=>clock,enabled:()=>true}),decoded};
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
 assert.equal(q.expected,'1600000');assert.equal(q.minimum,'1584000');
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
