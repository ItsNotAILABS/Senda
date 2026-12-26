import {Buffer} from 'buffer';
import {PublicKey,Transaction,ComputeBudgetProgram,SystemProgram} from '@solana/web3.js';
import {nativeActionTerms,nativeQuoteReview,quoteTestUnits,quoteDevnetSol,signedTestUnits} from './native-review.mjs';
const PROGRAM=new PublicKey('GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y');
const MINT=new PublicKey('3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ');
const DAO=new PublicKey('4qXyczAr5DuBVaHUwmZT5Xt6hgQ6RwqBYcFGtrv8QEph');
const TOKEN=new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const ASSOCIATED=new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const SWAP=[248,198,158,145,225,117,135,200],CLAIM=[161,215,24,59,14,236,242,221];
const directions=['usdcToYes','usdcToNo','yesToUsdc','noToUsdc'];
const $=id=>document.getElementById(id);
const text=(id,t)=>{const node=$(id);if(node.textContent!==t)node.textContent=t;};
const globals=()=>window.phantom?.solana;
const derive=(seed,market)=>PublicKey.findProgramAddressSync([Buffer.from(seed,'utf8'),market.toBuffer()],PROGRAM)[0];
const ata=(owner,mint)=>PublicKey.findProgramAddressSync([owner.toBuffer(),TOKEN.toBuffer(),mint.toBuffer()],ASSOCIATED)[0];
const equal=(a,b)=>a?.equals(b)===true;
const norm=(n)=>{const x=BigInt(n);return [x/1000000n,String(x%1000000n).padStart(6,'0').replace(/0+$/,'')].filter(x=>x!=='').join('.');};
const subunits=text=>{
 if(!/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/.test(text))return null;
 const [whole,fraction='']=text.split('.'),n=BigInt(whole)*1000000n+BigInt(fraction.padEnd(6,'0'));
 return n>0n&&n<=100000000n?String(n):null;
};
const key=x=>new PublicKey(x);
export function exact(route,wallet,market,minExpected,amountExpected,action,authority){
 if(route.network!=='devnet'||route.wallet!==wallet||route.market!==market||route.action!==action||
    route.amount!==amountExpected||route.minimum!==minExpected||!equal(key(route.program),PROGRAM)||!equal(key(route.collateralMint),MINT))throw Error('Review does not match this wallet and market');
 const gain=BigInt(route.expected),floor=BigInt(minExpected);
 if(gain<=0n||floor<=0n||(action==='claim'?gain!==floor:floor!==gain*99n/100n))throw Error('Unexpected minimum output');
 const tx=Transaction.from(Buffer.from(route.transaction,'base64')), signer=key(wallet),marketKey=key(market);
 const yes=derive('yes_mint',marketKey),no=derive('no_mint',marketKey),vault=derive('vault',marketKey);
 const tokens=[MINT,yes,no],atas=tokens.map(mint=>ata(signer,mint));
 if(!equal(tx.feePayer,signer)||tx.recentBlockhash!==route.blockhash||tx.signatures.length!==1||
    tx.signature||tx.instructions.length!==5)throw Error('Unexpected transaction envelope');
 const [compute,...ixs]=tx.instructions;
 if(!equal(compute.programId,ComputeBudgetProgram.programId)||compute.keys.length!==0||compute.data.length!==5||
    compute.data[0]!==2||compute.data.readUInt32LE(1)!==1400000)throw Error('Unexpected network settings');
 function check(ix,program,keys){
  if(!equal(ix.programId,program)||ix.keys.length!==keys.length||!keys.every((k,i)=>equal(ix.keys[i]?.pubkey,k)))throw Error('Unexpected transaction accounts');
 }
 for(let i=0;i<3;i++){
  const ix=ixs[i];check(ix,ASSOCIATED,[signer,atas[i],signer,tokens[i],SystemProgram.programId,TOKEN]);
  if(ix.data.length!==1||ix.data[0]!==1)throw Error('Unexpected token account instruction');
 }
 const ix=ixs[3],b=ix.data,expected=[signer,marketKey,MINT,yes,no,vault];
 const swapIndex=directions.indexOf(action);
 if(action==='claim'){
  check(ix,PROGRAM,[...expected,atas[1],atas[2],atas[0],TOKEN]);
  if(b.length!==16||!b.subarray(0,8).equals(Buffer.from(CLAIM))||b.readBigUInt64LE(8)!==BigInt(amountExpected)||minExpected!==amountExpected)throw Error('Claim amount changed');
 }else{
  const creator=key(authority),creatorAta=equal(creator,signer)?PROGRAM:ata(creator,MINT);
  check(ix,PROGRAM,[...expected,...atas,ata(DAO,MINT),creatorAta,TOKEN]);
  if(swapIndex<0||b.length!==25||!b.subarray(0,8).equals(Buffer.from(SWAP))||b[8]!==swapIndex||b.readBigUInt64LE(9)!==BigInt(amountExpected)||b.readBigUInt64LE(17)!==BigInt(minExpected))throw Error('Order terms changed');
 }
 // Only the connected wallet may sign this message. Every writable account is pinned above.
 if(tx.compileMessage().header.numRequiredSignatures!==1)return null;
 return tx;
}
async function call(op,body,params={}){
 const u=new URL('/api/native',location.origin);u.search=new URLSearchParams({op,...params});
 const r=await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(24_000),...(body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{})});
 const reply=await r.json();
 if(!r.ok)throw Error(reply.error||'The Devnet service is unavailable');
 if(reply.network!=='devnet')throw Error('Unexpected network');
 return reply;
}
const abi={buy:{yes:'usdcToYes',no:'usdcToNo'},sell:{yes:'yesToUsdc',no:'noToUsdc'}};
const sigPattern=/^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const marketPattern=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
// Older builds treated an expired blockhash and missing history as terminal.
// Recover those saved records too; only exact finalized evidence can release them.
const unresolvedStatus=status=>['submitted','unknown','pending','unverified','expired'].includes(status);
export function knownMarketIds(store,wallet,current){
 const allow=id=>{try{return marketPattern.test(id)&&new PublicKey(id).toBase58()===id;}catch{return false;}};
 const ids=new Set();
 const add=id=>{if(allow(id)&&ids.size<16)ids.add(id);};
 add(current);
 if(!wallet)return [...ids];
 const prefix='senda-pmamm-devnet:'+wallet+':';
 try{
  for(let i=0;i<store.length&&ids.size<16;i++){
   const k=store.key(i);
   if(!k?.startsWith(prefix))continue;
   const id=k.slice(prefix.length);
   try{
    const record=JSON.parse(store.getItem(k));
    if(record?.wallet===wallet&&record.market===id&&sigPattern.test(record.signature)&&unresolvedStatus(record.status))add(id);
   }catch{}
  }
  for(const entry of JSON.parse(store.getItem('senda-pmamm-receipts:'+wallet)||'[]')){
   if(entry?.wallet===wallet&&entry.status==='finalized'&&sigPattern.test(entry.signature))add(entry.market);
  }
 }catch{}
 return [...ids];
}
export function mountWallet(){
 let wallet='',market=null,selected='yes',position=null,quote=null,revision=0,busy=false,pending=null,scopeEpoch=0;
 const historyKey=(who=wallet)=>['senda-pmamm-receipts',who].join(':');
 const claimScope=()=>({wallet,market:market?.id,epoch:scopeEpoch});
 const sameScope=s=>s.wallet===wallet&&s.market===market?.id&&s.epoch===scopeEpoch;
 const exactReceipt=(r,w,m)=>r?.network==='devnet'&&r.wallet===w&&r.market===m&&
  typeof r.signature==='string'&&sigPattern.test(r.signature)&&Number.isSafeInteger(r.slot)&&r.slot>0&&
  typeof r.amount==='string'&&/^[1-9]\d{0,8}$/.test(r.amount)&&BigInt(r.amount)<=100000000n&&
  typeof r.minimum==='string'&&/^[1-9]\d{0,8}$/.test(r.minimum)&&BigInt(r.minimum)<=100000000n&&
  [...directions,'claim'].includes(r.action);
 const validFinalized=(r,w,m)=>exactReceipt(r,w,m)&&r.status==='finalized'&&
  typeof r.received==='string'&&/^[1-9]\d{0,19}$/.test(r.received)&&BigInt(r.received)<=(1n<<64n)-1n&&
  (r.action==='claim'?r.amount===r.minimum&&r.received===r.amount:BigInt(r.received)>=BigInt(r.minimum));
 const validFailed=(r,w,m)=>exactReceipt(r,w,m)&&r.status==='failed';
 const matchesPending=(r,p)=>r.signature===p.signature&&r.wallet===p.wallet&&r.market===p.market&&
  r.action===p.action&&r.amount===p.amount&&r.minimum===p.minimum;
 function archiveReceipt(r,s){
  if(!sameScope(s)||!validFinalized(r,s.wallet,s.market))return false;
  try{
   let past=[];
   try{const persisted=JSON.parse(localStorage.getItem(historyKey(s.wallet))||'[]');if(Array.isArray(persisted))past=persisted;}catch{}
   localStorage.setItem(historyKey(s.wallet),JSON.stringify([r,...past.filter(x=>x?.signature!==r.signature)].slice(0,40)));
   loadHistory();
   return true;
  }catch{return false;}
 }
 function loadHistory(){
  const box=$('native-history');box.replaceChildren();
  try{for(const entry of JSON.parse(localStorage.getItem(historyKey())||'[]')){
   if(!validFinalized(entry,wallet,entry?.market)||typeof entry.market!=='string'||!marketPattern.test(entry.market))continue;
   const link=document.createElement('a');link.href='https://explorer.solana.com/tx/'+entry.signature+'?cluster=devnet';
   link.target='_blank';link.rel='noopener noreferrer';link.textContent=(entry.action.startsWith('usdc')?'Buy':entry.action==='claim'?'Claim':'Sell')+' · '+norm(entry.received)+' test units · slot '+entry.slot;box.append(link);
  }}catch{}
  if(!box.children.length)box.textContent='No finalized receipts saved in this browser.';
 }
 const storage=()=>['senda-pmamm-devnet',wallet,market?.id].join(':');
 const actions=()=>document.querySelectorAll('[data-native-busy]');
 function lock(on){busy=on;for(const ctl of actions())ctl.disabled=on;state();}
 function clear(){
  revision++;quote=null;$('native-review').hidden=true;$('native-review-settlement').hidden=true;
  for(const id of ['native-review-input','native-review-output','native-review-minimum','native-review-win',
    'native-review-win-min','native-review-loss','native-review-win-net','native-review-win-min-net',
    'native-review-loss-net','native-review-expiry','native-review-fee','native-review-note','native-review-evidence'])text(id,'');
  state();
 }
 function getAction(){const a=$('native-action').value;return a==='claim'?'claim':abi[a]?.[selected];}
 function showSize(){
  const action=getAction(),kind=$('native-action').value,terms=nativeActionTerms(action,position?.market.winning);
  const raw=$('native-size').value.trim(),amount=subunits(raw),idx=terms?.kind==='buy'?0:terms?.side==='YES'?1:2;
  const held=position&&terms?BigInt(position.balances[idx]):null;
  const sideLabel=$('native-side').closest('label');
  sideLabel.hidden=kind==='claim';
  for(const b of document.querySelectorAll('[data-native-size]')){b.hidden=kind==='buy';b.disabled=busy||!position||!terms||held===0n;}
  text('native-size-label',terms?(kind==='buy'?'Spend (mUSDC)':kind==='sell'?'Sell ('+terms.input+' units)':'Claim ('+terms.input+' units)'):'Amount in test units');
  let note=!position?'Connect your wallet to see available units.':!terms?'The finalized winning side is unavailable.':
   quoteTestUnits(held)+' '+terms.input+' held · up to 100 units per review.';
  if(raw&&!amount)note='Use 0.000001–100 units with up to six decimal places.';
  else if(position&&((kind==='claim'&&!position.market.resolved)||(kind!=='claim'&&!position.market.open)))note='This market is not accepting this action.';
  else if(amount&&held!==null&&BigInt(amount)>held)note='This exceeds your last verified '+terms.input+' balance.';
  else if(amount&&held!==null)note='Review this exact size. Estimates come from an unsigned Devnet simulation.';
  text('native-size-hint',note);
  return !!amount&&held!==null&&BigInt(amount)<=held;
 }
 function state(){
  const active=!!wallet&&!!market&&!busy;
  if(quote){
   const seconds=Math.ceil((quote.expiry-Date.now())/1000);
   if(seconds<1){
    clear();
    text('native-status','Review expired. Get a fresh simulation before signing.');
    return;
   }
   text('native-review-expiry',seconds+'s left');
  }
  $('native-confirm').disabled=!active||!quote||!!pending;
  const sizeReady=showSize();
  const accepts=$('native-action').value==='claim'?position?.market.resolved:position?.market.open;
  $('native-quote').disabled=!active||!position||!!pending||!accepts||!sizeReady;
  $('native-sync').disabled=!active;
  $('native-check').disabled=!active||!pending;
  $('native-receipt-lookup').disabled=!active;
  $('native-buy-option').disabled=!position?.market.open;
  $('native-sell-option').disabled=!position?.market.open;
  $('native-claim-option').disabled=!position?.market.resolved;
 }
 function paintReview(v){
  const label=(n,unit)=>quoteTestUnits(n)+' '+unit;
  const net=n=>'Net '+signedTestUnits(n)+' mUSDC before SOL charges';
  text('native-review-title',v.kind==='buy'?'Buy '+v.side:v.kind==='sell'?'Sell '+v.side:'Claim '+v.side);
  text('native-review-input-label',v.kind==='buy'?'You spend':v.kind==='sell'?'You sell':'Winning units redeemed');
  text('native-review-output-label',v.kind==='claim'?'Simulated claim payout':v.kind==='sell'?'Estimated proceeds':'Estimated units received');
  text('native-review-input',label(v.amount,v.input));
  text('native-review-output',label(v.expected,v.output));
  text('native-review-minimum-label',v.kind==='claim'?'Fixed redemption':'Minimum accepted by transaction');
  text('native-review-minimum',label(v.minimum,v.output));
  const q=v.settlement;
  $('native-review-settlement').hidden=!q;
  if(q){
   text('native-review-win-label','If '+v.side+' wins');
   text('native-review-win',label(q.ifWinGross,'mUSDC'));
   text('native-review-win-net',net(q.ifWinNet));
   text('native-review-win-min',label(q.ifWinMinimumGross,'mUSDC'));
   text('native-review-win-min-net',net(q.ifWinMinimumNet));
   text('native-review-loss-label','If '+v.side+' loses');
   text('native-review-loss',label(q.ifLoseGross,'mUSDC'));
   text('native-review-loss-net',net(q.ifLoseNet));
  }
  text('native-review-note',v.kind==='buy'?'If held until a finalized outcome. No forecast probability or guaranteed fill. A later claim uses Devnet SOL separately.':
   v.kind==='sell'?'Proceeds, not profit. Original cost basis is not known.':
   'Only the finalized winning side can be claimed. This is not a receipt.');
  text('native-review-fee','Separate charges: '+quoteDevnetSol(v.fee)+' Devnet SOL network fee'+
   (v.newTokenAccounts?' · '+quoteDevnetSol(v.rent)+' Devnet SOL estimated rent for '+v.newTokenAccounts+' new token account'+(v.newTokenAccounts===1?'':'s'):
   ' · no new token account rent expected')+'.');
  text('native-review-evidence','Unsigned simulation · Devnet slot '+v.simulationSlot+' · balance snapshot '+v.balanceSlot+(v.kind!=='claim'?' · PM-AMM fees reflected in simulated output.':'.'));
 }
 function showPending(x){
  pending=x;
  const a=$('native-explorer');
  a.hidden=!pending;
  if(pending)a.href='https://explorer.solana.com/tx/'+pending.signature+'?cluster=devnet';
  state();
 }
 async function reload(){
  if(!wallet||!market)return;
  const who=wallet,where=market.id;
  const [p,portfolio]=await Promise.all([
   call('position',null,{wallet:who,market:where}),
   call('portfolio',null,{wallet:who,markets:knownMarketIds(localStorage,who,where).join(',')}).catch(()=>null)
  ]);
  if(wallet!==who||market?.id!==where)return;
  if(p.wallet!==who||p.market?.id!==where||!Array.isArray(p.balances)||p.balances.length!==3||p.balances.some(x=>typeof x!=='string'||!/^\d+$/.test(x)))throw Error('Position did not match the connected wallet');
  position=p;
  text('native-collateral',norm(p.balances[0])+' mUSDC');text('native-yes-balance',norm(p.balances[1]));text('native-no-balance',norm(p.balances[2]));
  text('native-net-sol',norm((BigInt(p.solLamports)/1000n).toString())+' devnet SOL');
  text('native-market-status',p.market.resolved?'Resolved: '+(p.market.winning||'unverified').toUpperCase():p.market.open?'Trading open on Devnet':'Closed or not started');
  text('native-snapshot','Finalized balances · slot '+p.slot);
  if(p.market.resolved)$('native-action').value='claim';
  else if($('native-action').value==='claim')$('native-action').value='buy';
  const list=$('native-portfolio');list.replaceChildren();
  if(!portfolio||portfolio.wallet!==who){text('native-portfolio-status','Portfolio unavailable. The selected market balances are separate.');}
  else{
   const count=portfolio.positions.length;
   const gap=portfolio.directoryAvailable===false?' Browse data is unavailable.':'';
   const missed=portfolio.unverifiedMarkets?.length?' Some held markets could not be verified. Try their addresses below.':'';
   text('native-portfolio-status',(count?count+' verified '+(count===1?'position':'positions'):'No verified positions')+' in browse and known markets.'+gap+missed);
   for(const row of portfolio.positions){
    const link=document.createElement('a');const u=new URL('/',location.origin);u.search=new URLSearchParams({mode:'devnet',market:row.market.id});
    link.href=u.href;link.textContent=row.market.title+' · YES '+norm(row.yes)+' / NO '+norm(row.no);list.append(link);
   }
  }
  state();
 }
 function restore(){
  showPending(null);if(!wallet||!market)return;
  try{const v=JSON.parse(localStorage.getItem(storage()));if(v?.wallet===wallet&&v?.market===market.id&&sigPattern.test(v.signature)&&unresolvedStatus(v.status)){
   showPending(v);text('native-status','An earlier signature is not reconciled yet. Check it before sending another order.');
  }}catch{}
 }
 function flip(w){
  const next=w?.toBase58?.()||'';
  if(next===wallet)return;
  wallet=next;scopeEpoch++;position=null;clear();loadHistory();
  $('native-receipt-signature').value='';text('native-receipt-recovery-result','');
  for(const id of ['native-collateral','native-yes-balance','native-no-balance','native-net-sol','native-snapshot','native-market-status'])text(id,'—');
  $('native-portfolio').replaceChildren();text('native-portfolio-status','Connect and refresh to see positions.');
  restore();text('native-connect',wallet?wallet.slice(0,6)+'…'+wallet.slice(-4):'Connect Phantom');
  if(wallet&&market)void reload().catch(e=>text('native-status',e.message));
 }
 $('native-connect').addEventListener('click',async()=>{
  const p=globals();if(!p?.isPhantom||typeof p.signTransaction!=='function'){text('native-status','Use Phantom in a supported browser or open this Senda link inside Phantom. No seed phrase is needed.');return;}
  try{
   const found=await p.connect();flip(found.publicKey||p.publicKey);
   p.removeListener?.('accountChanged',flip);p.on?.('accountChanged',flip);
   p.removeListener?.('disconnect',onDisconnect);p.on?.('disconnect',onDisconnect);
  }catch{text('native-status','Wallet connection was not granted.');}
 });
 function onDisconnect(){flip(null);}
 $('native-recover').addEventListener('submit',event=>{
  event.preventDefault();
  const candidate=$('native-recover-address').value.trim();
  try{
   if(!marketPattern.test(candidate)||new PublicKey(candidate).toBase58()!==candidate)throw Error();
  }catch{text('native-status','Enter a valid Solana market address.');return;}
  const url=new URL('/',location.origin);url.search=new URLSearchParams({mode:'devnet',market:candidate});
  location.assign(url);
 });
 $('native-sync').addEventListener('click',async()=>{clear();lock(true);try{await reload();}catch(e){text('native-status',e.message);}finally{lock(false);}});
 for(const id of ['native-action','native-side','native-size'])$(id).addEventListener('input',()=>{selected=$('native-side').value;clear();});
 for(const b of document.querySelectorAll('[data-native-size]'))b.addEventListener('click',()=>{
  if(!position||$('native-action').value==='buy')return;
  const idx=$('native-action').value==='claim'?(position.market.winning==='yes'?1:2):selected==='yes'?1:2;
  const count=BigInt(position.balances[idx])*BigInt(b.dataset.nativeSize)/100n;
  $('native-size').value=norm(count);clear();
 });
 $('native-quote').addEventListener('click',async()=>{
  const n=subunits($('native-size').value.trim());
  if(!n){text('native-status','Enter an amount from 0.000001 to 100 test units.');return;}
  clear();lock(true);const rev=revision,w=wallet,m=market.id,action=getAction();
  try{
   text('native-status','Simulating this exact order against Solana Devnet…');
   const q=await call('quote',{wallet:w,market:m,action,amount:n});
   if(rev!==revision||w!==wallet||market?.id!==m)return;
   if(!position||q.expiry<=Date.now()||!exact(q,w,m,q.minimum,n,action,position.market.authority))throw Error('Review expired or did not match');
   const view=nativeQuoteReview(q,{winner:position.market.winning});
   if(!view)throw Error('This review could not be verified. No order is ready to sign.');
   quote=q;paintReview(view);$('native-review').hidden=false;
   text('native-status','Live Devnet simulation returned. Nothing has been signed or submitted.');
  }catch(e){text('native-status',e.message);}finally{lock(false);}
 });
 function rememberForMatchingPending(r){
  if(!pending||!matchesPending(r,pending))return false;
  try{localStorage.setItem(storage(),JSON.stringify({...pending,...r}));}catch{return false;}
  showPending(null);
  if(r.status==='finalized'){
   $('native-explorer').href='https://explorer.solana.com/tx/'+r.signature+'?cluster=devnet';
   $('native-explorer').hidden=false;
  }
  return true;
 }
 async function check(){
  if(!pending)return;
  const p=pending,s=claimScope();
  let r;
  try{r=await call('receipt',p);}catch(e){if(sameScope(s))throw e;return;}
  if(!sameScope(s)||r.signature!==p.signature||pending?.signature!==p.signature)return;
  if(matchesPending(r,p)&&validFinalized(r,s.wallet,s.market)){
   const saved=archiveReceipt(r,s),released=rememberForMatchingPending(r);
   text('native-status','Finalized on Devnet · slot '+r.slot+' · received '+norm(r.received)+' test units.'+
    (saved?'':' Browser history could not be saved.')+(released?'':' Recovery storage unavailable. The order remains locked.'));
   await reload();
  }else if(matchesPending(r,p)&&validFailed(r,s.wallet,s.market)){
   const released=rememberForMatchingPending(r);
   text('native-status','This exact finalized transaction failed. No position changes were certified.'+
    (released?'':' Recovery storage unavailable. The order remains locked.'));
  }else if(r.status==='pending'||r.status==='expired'){
   text('native-status','No finalized transaction found yet. An expired blockhash is not proof of failure. Check the same signature again; don’t resend.');
  }else text('native-status','The chain did not prove the expected token changes. Keep this signature for reconciliation.');
 }
 $('native-receipt-recovery').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!wallet||!market||busy)return;
  const s=claimScope(),signature=$('native-receipt-signature').value.trim(),status='native-receipt-recovery-result';
  if(!sigPattern.test(signature)){text(status,'Paste a Solana transaction signature, not a link.');return;}
  lock(true);text(status,'Checking the selected wallet and market against finalized Devnet data…');
  try{
   const r=await call('recoverReceipt',{wallet:s.wallet,market:s.market,signature});
   if(!sameScope(s))return;
   if(r.signature!==signature)throw Error('Receipt did not match the requested signature');
   if(validFinalized(r,s.wallet,s.market)){
    const saved=archiveReceipt(r,s);
    rememberForMatchingPending(r);
    text(status,'Verified exact Devnet receipt · slot '+r.slot+' · received '+norm(r.received)+' test units.'+
     (saved?' Saved in this browser.':' Browser history was unavailable.'));
   }else if(validFailed(r,s.wallet,s.market)){
    rememberForMatchingPending(r);
    text(status,'This exact finalized transaction failed. No position changes were certified.');
   }else if(r.status==='pending')text(status,'No finalized transaction found yet. This is not permission to resend.');
   else text(status,'This lookup did not prove the expected token movement.');
  }catch{if(sameScope(s))text(status,'Couldn’t verify this exact receipt. Check the wallet, market and signature before trying again.');}
  finally{lock(false);}
 });
 $('native-confirm').addEventListener('click',async()=>{
  const q=quote,p=globals(),rev=revision,s=claimScope();
  if(!q||!p||q.expiry<=Date.now()||!wallet||!market||pending){clear();return;}
  lock(true);
  try{
   const w=wallet,m=market.id;
   const tx=exact(q,w,m,q.minimum,subunits($('native-size').value.trim()),getAction(),position.market.authority);
   if(!tx||p.publicKey?.toBase58()!==w)throw Error('Connected wallet changed');
   const message=tx.serializeMessage().toString('base64');
   text('native-status','Confirm this Devnet-only order in Phantom.');
   const signed=await p.signTransaction(tx);
   if(rev!==revision||w!==wallet||m!==market.id||q.expiry<=Date.now()||signed.serializeMessage().toString('base64')!==message)throw Error('The review changed or expired. Nothing was submitted.');
   const fingerprint=signed.signature;
   if(!fingerprint)throw Error('Wallet signature not supplied.');
   // Derive the signature before the network call, so an ambiguous response can never trigger a second send.
   const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
   let num=0n,signature='';for(const b of fingerprint)num=(num<<8n)+BigInt(b);
   while(num>0n){signature=alphabet[Number(num%58n)]+signature;num/=58n;}
   for(const b of fingerprint){if(b!==0)break;signature='1'+signature;}
   const record={wallet:w,market:m,action:q.action,amount:q.amount,minimum:q.minimum,blockhash:q.blockhash,lastValidBlockHeight:q.lastValidBlockHeight,signature,status:'unknown'};
   const storeKey=storage();
   try{localStorage.setItem(storeKey,JSON.stringify(record));}catch{throw Error('Browser recovery storage is unavailable; nothing was submitted.');}
   showPending(record);clear();
   try{
    const r=await call('submit',{quote:q,transaction:signed.serialize().toString('base64')});
    // Signatures are never replaced by an HTTP response.
    if(r.signature!==signature)throw Error('Signature mismatch');
    record.status=r.status;localStorage.setItem(storeKey,JSON.stringify(record));
    if(sameScope(s))text('native-status',r.status==='submitted'?'Submitted to Devnet. Not a fill until the receipt proves the token movement.':'Submission status unknown. Check the same signature; don’t resend.');
   }catch{if(sameScope(s))text('native-status','Submission status unknown. Check the same signature; don’t resend.');}
   try{if(sameScope(s))await check();}catch{}
  }catch(e){if(sameScope(s)){clear();text('native-status',e.message||'Wallet signing was cancelled.');}}finally{lock(false);}
 });
 $('native-check').addEventListener('click',async()=>{const s=claimScope();lock(true);try{await check();}catch(e){if(sameScope(s))text('native-status',e.message+' Check the same signature again.');}finally{lock(false);}});
 loadHistory();setInterval(state,1000);
 return {market(next,side){
  if(!next||next.id!==market?.id){
   market=next;scopeEpoch++;position=null;clear();
   $('native-receipt-signature').value='';text('native-receipt-recovery-result','');
   for(const id of ['native-collateral','native-yes-balance','native-no-balance','native-net-sol','native-snapshot','native-market-status'])text(id,'—');
   restore();
   if(wallet&&next)void reload().catch(e=>text('native-status',e.message));
  }
  if(side&&side!==selected){selected=side;$('native-side').value=side;clear();}
 },state};
}
