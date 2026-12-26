import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import {Connection,PublicKey,Transaction,ComputeBudgetProgram} from '@solana/web3.js';
import {TOKEN_PROGRAM_ID,getAssociatedTokenAddressSync,createAssociatedTokenAccountIdempotentInstruction} from '@solana/spl-token';
import {GENESIS,PROGRAM,MINT} from '../api/native.mjs';

const require=createRequire(import.meta.url);
const {PmAmmClient}=require('@pm-amm/sdk');
const {BN}=require('@anchor-lang/core');
const loopback='127.0.0.1';
async function listening(server){await new Promise((resolve,reject)=>server.listen(0,loopback,resolve).once('error',reject));return server.address().port;}
const close=server=>new Promise(resolve=>server.close(resolve));


async function browserRecovery(origin,{wallet,market,authority,signature}){
 const {chromium}=require('playwright');
 for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
  const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--disable-gpu','--single-process','--no-zygote']});
  try{
   const context=await browser.newContext({viewport,locale:'en-US',isMobile:viewport.width===390,hasTouch:viewport.width===390});
   try{
    const page=await context.newPage(),nativeCalls=[],errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let receiptMode='expired';
    const record={wallet,market,signature,status:'expired',action:'usdcToYes',amount:'1000000',minimum:'1584000'};
    const key='senda-pmamm-devnet:'+wallet+':'+market;
    await page.addInitScript(({wallet,key,record})=>{
     localStorage.setItem(key,JSON.stringify(record));
     // Fake connector exposes no real wallet or signer.
     const publicKey={toBase58:()=>wallet};
     window.phantom={solana:{isPhantom:true,publicKey,connect:async()=>({publicKey}),
      on:()=>{},removeListener:()=>{},signTransaction:async()=>{throw Error('Fixture: signing is forbidden');}}};
    },{wallet,key,record});
    await page.route('**/*',async route=>{
     const u=new URL(route.request().url());
     if(u.origin!==origin)return route.abort();
     if(u.pathname!=='/api/native')return route.continue();
     const op=u.searchParams.get('op');nativeCalls.push(op);
     let reply;
     if(op==='position')reply={network:'devnet',wallet,market:{id:market,authority,open:true,resolved:false,winning:null},slot:160,
      balances:['5000000','1200000','0'],solLamports:'1000000000'};
     else if(op==='portfolio')reply={network:'devnet',wallet,positions:[],directoryAvailable:true};
     else if(op==='receipt'){
      const body=route.request().postDataJSON();
      assert.equal(body.signature,signature);
      if(receiptMode==='expired')reply={network:'devnet',signature,status:'expired'};
      else reply={network:'devnet',signature,status:'finalized',wallet,market,slot:151,action:'usdcToYes',
       amount:receiptMode==='wrong-size'?'3000000':'1000000',minimum:'1584000',received:'1600000'};
     }else{return route.fulfill({status:403,body:'Unexpected fixture mutation'});}
     return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(reply)});
    });
    await page.goto(origin+'/?mode=devnet&market='+market,{waitUntil:'networkidle'});
    await page.locator('#yes').click();
    await page.locator('#size-mode').selectOption('contracts');
    await page.locator('#position-size').fill('10');
    await page.locator('#entry-price').fill('40');
    assert.match(await page.locator('#settlement-basis').textContent(),/one mUSDC test unit/);
    assert.equal(await page.locator('#calc-win').textContent(),'10.00 test units');
    await page.locator('#assumptions summary').click();
    assert.equal(await page.locator('#settle-price').getAttribute('readonly'),'');
    assert.equal(await page.locator('#alternate-wrap').isVisible(),false);
    await page.locator('#native-connect').click();
    await page.waitForFunction(()=>!document.getElementById('native-check').disabled&&document.getElementById('native-collateral').textContent.includes('mUSDC'));
    await page.locator('#native-size').fill('1');
    assert.equal(await page.locator('#native-quote').isDisabled(),true);
    await page.locator('#native-check').click();
    await page.waitForFunction(()=>document.getElementById('native-status').textContent.includes('not proof of failure'));
    assert.equal(await page.locator('#native-quote').isDisabled(),true);
    receiptMode='wrong-size';await page.locator('#native-check').click();
    await page.waitForFunction(()=>document.getElementById('native-status').textContent.includes('Keep this signature'));
    assert.equal(await page.locator('#native-check').isDisabled(),false);
    receiptMode='finalized';await page.locator('#native-check').click();
    await page.waitForFunction(()=>document.getElementById('native-check').disabled&&!document.getElementById('native-quote').disabled);
    assert.equal(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).status,key),'finalized');
    assert.ok(nativeCalls.every(op=>['position','portfolio','receipt'].includes(op)));
    assert.equal(nativeCalls.filter(op=>op==='receipt').length,3);
    assert.deepEqual(errors,[]);
    console.log('Chromium recovery smoke passed at '+viewport.width+'×'+viewport.height+' (no signing or submission)');
   }finally{await context.close();}
  }finally{await browser.close();}
 }
}

test('Actual Predict HTTP serves and verifies a finalized receipt with execution disabled',async t=>{
 const wallet=new PublicKey(Buffer.alloc(32,1)),otherWallet=new PublicKey(Buffer.alloc(32,3));
 const authority=new PublicKey(Buffer.alloc(32,6)),program=new PublicKey(PROGRAM),mint=new PublicKey(MINT);
 const market=new PublicKey('JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c'),sig='A'.repeat(88);
 const pm=PmAmmClient.readOnly(new Connection('http://127.0.0.1:9'),program,mint);
 const mints=[mint,pm.yesMint(market),pm.noMint(market)],atas=mints.map(k=>getAssociatedTokenAddressSync(k,wallet));
 const now=Math.floor(Date.now()/1000),amount=1000000n,minimum=1584000n;
 const tx=new Transaction({feePayer:wallet,recentBlockhash:authority.toBase58()})
  .add(ComputeBudgetProgram.setComputeUnitLimit({units:1_400_000}));
 for(let i=0;i<mints.length;i++)tx.add(createAssociatedTokenAccountIdempotentInstruction(wallet,atas[i],wallet,mints[i],TOKEN_PROGRAM_ID));
 tx.add(await pm.ix.swap({signer:wallet,market,direction:'usdcToYes',amountIn:amount,minOutput:minimum,creatorAuthority:authority}));
 assert.equal(tx.signature,null);
 const msg=tx.compileMessage(),n=msg.accountKeys.length,fixed=x=>new BN((BigInt(x)<<48n).toString());
 const title=Buffer.alloc(64);title.write('Receipt recovery HTTP fixture');
 const encoded=await pm.program.coder.accounts.encode('market',{
  authority,marketId:new BN(0),collateralMint:mint,yesMint:mints[1],noMint:mints[2],
  vault:PublicKey.findProgramAddressSync([Buffer.from('vault'),market.toBuffer()],program)[0],
  startTs:new BN(now-150),endTs:new BN(now+400),lZero:fixed(15_000_000),reserveYes:fixed(120_000_000),reserveNo:fixed(90_000_000),
  lastAccrualTs:new BN(now),cumYesPerShare:new BN(0),cumNoPerShare:new BN(0),totalYesDistributed:new BN(0),totalNoDistributed:new BN(0),
  totalLpShares:new BN(1),resolved:false,winningSide:0,bump:1,name:[...title],initialPriceBps:5000,group:authority,
  unclaimedExcessYes:new BN(0),unclaimedExcessNo:new BN(0)
 });
 const marketData=Buffer.alloc(443);encoded.copy(marketData);
 const account={data:[marketData.toString('base64'),'base64'],executable:false,owner:PROGRAM,lamports:1,rentEpoch:0};
 const balances=raw=>raw.map((v,i)=>({
  accountIndex:msg.accountKeys.findIndex(k=>k.equals(atas[i])),mint:mints[i].toBase58(),owner:wallet.toBase58(),programId:TOKEN_PROGRAM_ID.toBase58(),
  uiTokenAmount:{amount:String(v),decimals:6,uiAmount:v/1e6,uiAmountString:String(v/1e6)}
 }));
 const originalEvidence={slot:151,version:'legacy',blockTime:now,transaction:{
  signatures:[sig],message:{header:msg.header,recentBlockhash:msg.recentBlockhash,accountKeys:msg.accountKeys.map(k=>k.toBase58()),instructions:msg.instructions}
 },meta:{err:null,fee:5000,preBalances:Array(n).fill(100),postBalances:Array(n).fill(100),
  preTokenBalances:balances([5000000,1200000,0]),postTokenBalances:balances([4000000,2800000,0])}};
 let evidence=structuredClone(originalEvidence);
 const calls=[];
 const rpc=createServer(async(req,res)=>{
  const raw=[];for await(const b of req)raw.push(b);
  const {method,id,params}=JSON.parse(Buffer.concat(raw));
  calls.push([method,params]);
  const result=method==='getGenesisHash'?GENESIS:method==='getAccountInfo'?{context:{slot:160},value:params[0]===market.toBase58()?account:null}:
   method==='getProgramAccounts'?[]:
   method==='getTransaction'?params[0]===sig?evidence:null:
   method==='getSignatureStatuses'?{context:{slot:160},value:[null]}:
   method==='getBlockHeight'?201:
   method==='isBlockhashValid'?{context:{slot:160},value:false}:undefined;
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({jsonrpc:'2.0',id,...(result===undefined?{error:{code:-32601,message:'Not a read-only fixture call'}}:{result})}));
 });
 const rpcPort=await listening(rpc);
 try{
  const holder=createServer(),port=await listening(holder);await close(holder);
  const child=spawn(process.execPath,['server.mjs'],{
   cwd:new URL('../',import.meta.url),env:{PATH:process.env.PATH,PORT:String(port),
    SENDA_PREDICT_DEVNET_RPC:'http://'+loopback+':'+rpcPort,SENDA_PREDICT_DEVNET_WRITE:'false'},
    stdio:['ignore','ignore','pipe']
  });
  let logs='';child.stderr.on('data',b=>{logs=(logs+String(b)).slice(-2200);});
  try{
   const origin='http://'+loopback+':'+port;
   let page;
   for(let i=0;i<30;i++){
    if(child.exitCode!==null)assert.fail('Predict process exited: '+logs);
    try{page=await fetch(origin+'/');break;}catch{await delay(70);}
   }
   assert.equal(page?.status,200,'Senda Predict did not start: '+logs);
   assert.match(await page.text(),/Recover by Devnet transaction signature/);
   const post=(op,body)=>fetch(origin+'/api/native?op='+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
   const request={wallet:wallet.toBase58(),market:market.toBase58(),signature:sig};
   const response=await post('recoverReceipt',request),receipt=await response.json();
   assert.equal(response.status,200,JSON.stringify(receipt));assert.equal(response.headers.get('Cache-Control'),'no-store');
   assert.equal(receipt.status,'finalized');assert.equal(receipt.received,'1600000');assert.equal(receipt.signature,sig);
   // A provider may omit recordings; omission at an existing ATA is not zero.
   evidence.meta.preTokenBalances=originalEvidence.meta.preTokenBalances.filter(x=>x.mint!==mints[1].toBase58());
   const incomplete=await post('recoverReceipt',request);
   assert.equal(incomplete.status,200);
   assert.equal((await incomplete.json()).status,'unverified');
   evidence=structuredClone(originalEvidence);
   // An explicitly absent pre-transaction ATA has zero lamports, but the post row must be present.
   const outputIndex=msg.accountKeys.findIndex(k=>k.equals(atas[1]));
   evidence.meta.preBalances[outputIndex]=0;
   evidence.meta.preTokenBalances=evidence.meta.preTokenBalances.filter(x=>x.accountIndex!==outputIndex);
   evidence.meta.postTokenBalances=balances([4000000,1600000,0]);
   assert.equal((await (await post('recoverReceipt',request)).json()).status,'finalized');
   for(const mutate of [
    m=>{m.postTokenBalances=m.postTokenBalances.filter(x=>x.mint!==mints[2].toBase58());},
    m=>{m.preTokenBalances=m.preTokenBalances.filter(x=>x.mint!==mints[2].toBase58());},
    m=>{m.postTokenBalances.find(x=>x.mint===MINT).uiTokenAmount.decimals=9;},
    m=>{delete m.postTokenBalances.find(x=>x.mint===MINT).programId;},
    m=>{m.postTokenBalances.find(x=>x.mint===MINT).programId=PROGRAM;},
    m=>{m.postTokenBalances.find(x=>x.mint===mints[2].toBase58()).uiTokenAmount.amount='18446744073709551616';},
    m=>{m.preBalances.pop();},
    m=>{m.postBalances[outputIndex]=0;},
    m=>{m.fee=-1;},
   ]){
    evidence=structuredClone(originalEvidence); mutate(evidence.meta);
    const r=await post('recoverReceipt',request);
    const value=await r.json();
    assert.ok((r.status===200&&value.status==='unverified')||r.status===409,JSON.stringify(value));
   }
   evidence=structuredClone(originalEvidence);
   evidence.meta.err={InstructionError:[4,{Custom:1}]};
   assert.equal((await (await post('recoverReceipt',request)).json()).status,'failed');
   evidence=structuredClone(originalEvidence);
   assert.equal((await post('recoverReceipt',{...request,wallet:otherWallet.toBase58()})).status,409);
   const missing=await post('recoverReceipt',{...request,signature:'B'.repeat(88)});
   assert.equal((await missing.json()).status,'pending');
   // Even a null signature history and expired blockhash cannot certify that a transaction never landed.
   const uncertain=await post('receipt',{...request,signature:'B'.repeat(88),action:'usdcToYes',amount:'1000000',minimum:'1584000',lastValidBlockHeight:200,blockhash:authority.toBase58()});
   assert.equal((await uncertain.json()).status,'pending');
   assert.equal((await post('quote',{...request,action:'usdcToYes',amount:'1000000'})).status,403);
   assert.ok(calls.some(([method,params])=>method==='getTransaction'&&params[1].commitment==='finalized'));
   if(process.env.SENDA_PREDICT_BROWSER_SMOKE==='1')await browserRecovery(origin,{wallet:wallet.toBase58(),market:market.toBase58(),authority:authority.toBase58(),signature:sig});
   assert.ok(calls.every(([method])=>['getGenesisHash','getAccountInfo','getTransaction','getProgramAccounts'].includes(method)),JSON.stringify(calls.map(([method])=>method)));
  }finally{child.kill();}
 }finally{await close(rpc);}
});
