/** Senda-native PM-AMM. No keys or account custody, no automatic orders, and no mainnet fallback. */
import {createRequire} from 'node:module';
import {readReceiptIntent} from './receipt-intent.mjs';
import {Connection,PublicKey,Transaction,VersionedTransaction,ComputeBudgetProgram} from '@solana/web3.js';
import {i80f48ToNumber,priceFromReserves} from '@pm-amm/sdk/math';
import {getAssociatedTokenAddressSync,createAssociatedTokenAccountIdempotentInstruction,unpackAccount,TOKEN_PROGRAM_ID} from '@solana/spl-token';
const require=createRequire(import.meta.url);
const {PmAmmClient}=require('@pm-amm/sdk');
export const GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
export const PROGRAM='GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y';
export const MINT='3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ';
const pk=new PublicKey(PROGRAM),mint=new PublicKey(MINT);
const rpc=new Connection(process.env.SENDA_PREDICT_DEVNET_RPC||'https://api.devnet.solana.com',{
 commitment:'finalized',disableRetryOnRateLimit:true,fetch:(url,init)=>fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(7500)})
});
const SIG=/^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const A=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const fail=(status,message)=>Object.assign(new Error(message),{status});
const address=x=>{try{if(typeof x!=='string'||!A.test(x))throw Error();const out=new PublicKey(x);if(out.toBase58()!==x)throw Error();return out;}catch{throw fail(400,'Invalid public address');}};
export const actions=['usdcToYes','usdcToNo','yesToUsdc','noToUsdc','claim'];
const raw=x=>{if(typeof x!=='string'||!/^[1-9][0-9]{0,8}$/.test(x)||BigInt(x)>100000000n)throw fail(400,'Amount must be positive, at most 100 test units');return BigInt(x);};
const winners=x=>[0,1].includes(Number(x))?(Number(x)===0?'yes':'no'):null;
const toUnits=x=>x.toString();
const policy=()=>process.env.SENDA_PREDICT_DEVNET_WRITE!=='false';
const explorer=sig=>'https://explorer.solana.com/tx/'+sig+'?cluster=devnet';
const same=(a,b)=>a?.equals(b)===true;
export function routeAccounts(action,winning){
 const paths={usdcToYes:[0,1],usdcToNo:[0,2],yesToUsdc:[1,0],noToUsdc:[2,0],claim:winning==='yes'?[1,0]:winning==='no'?[2,0]:null};
 return paths[action]||null;
}
export function reconcile(before,after,input,output,units,floor){
 if(before.length!==3||after.length!==3)return null;
 const delta=after.map((x,i)=>x-before[i]);
 if(delta[input]!==-units||delta[output]<floor||delta[3-input-output]!==0n)return null;
 return {delta:delta.map(toUnits),received:toUnits(delta[output])};
}
const sigBytes='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encode58(bytes){
 let n=0n;for(const b of bytes)n=(n<<8n)+BigInt(b);
 let out='';while(n){out=sigBytes[Number(n%58n)]+out;n/=58n;}
 for(const b of bytes){if(b!==0)break;out='1'+out;}return out;
}
export function createNative({connection=rpc,client=PmAmmClient.readOnly(connection,pk,mint,{commitment:'finalized'}),clock=Date.now,enabled=policy}={}){
 let guardUntil=0, dir=null, dirUntil=0, guarding=null;
 const balancesAt=async(wallet,keys)=>connection.getMultipleAccountsInfoAndContext(keys.map(k=>getAssociatedTokenAddressSync(k,wallet)),{commitment:'finalized'});
 async function guard(){
  if(clock()<guardUntil)return;
  guarding??=connection.getGenesisHash().then(g=>{if(g!==GENESIS)throw fail(503,'RPC is not on Solana Devnet');guardUntil=clock()+30_000;}).finally(()=>{guarding=null;});
  await guarding;
 }
 const mints=market=>[mint,client.yesMint(market),client.noMint(market)];
 const ata=(wallet,keys)=>keys.map(k=>getAssociatedTokenAddressSync(k,wallet));
 function readAmount(row,account,k,wallet){
  if(!row)return 0n;
  const a=unpackAccount(account,row,TOKEN_PROGRAM_ID);
  if(!same(a.owner,wallet)||!same(a.mint,k)||a.isFrozen)throw fail(409,'Wallet token account does not match this market');
  return a.amount;
 }
 function marketData(id,m){
  const title=Buffer.from(m.name??[]).toString('utf8').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,180);
  const close=Number(m.endTs.toString())*1000,start=Number(m.startTs.toString())*1000;
  if(!Number.isSafeInteger(close)||close<=0||!Number.isSafeInteger(start)||start>=close||!title)return null;
  const open=!m.resolved&&start<=clock()&&clock()<close;
  // All three on-chain curve quantities use I80F48, not token integer units.
  const yes=m.reserveYes?i80f48ToNumber(m.reserveYes):0,no=m.reserveNo?i80f48ToNumber(m.reserveNo):0;
  let mark=null;
  if(open&&Number.isFinite(yes)&&Number.isFinite(no)&&yes>0&&no>0&&m.lZero){
   const l=i80f48ToNumber(m.lZero)*Math.sqrt((close-clock())/(close-start));
   if(l>0&&Number.isFinite(l)){const p=priceFromReserves(yes,no,l);if(p>=0&&p<=1)mark=p;}
  }
  return {id:id.toBase58(),title,close,start,open,resolved:!!m.resolved,winning:m.resolved?winners(m.winningSide):null,authority:m.authority.toBase58(),mark};
 }
 async function marketById(id){
  const k=address(id),info=await connection.getAccountInfo(k,'finalized');
  if(!info||info.executable||!same(info.owner,pk)||info.data.length!==443)throw fail(404,'Market not found on the pinned PM-AMM program');
  const decoded=client.program.coder.accounts.decode('market',info.data);
  if(!same(decoded.collateralMint,mint))throw fail(409,'This market uses different collateral');
  const summary=marketData(k,decoded);if(!summary)throw fail(503,'Market details are unavailable');
  return {k,decoded,summary};
 }
 async function directory(){
  if(dir&&clock()<dirUntil)return dir;
  // Pinned IDL offsets: collateral mint at 48; start/end timestamps at 176–191.
  // Request only the timestamp slice, bound hydration and verify each complete account.
  const accounts=await connection.getProgramAccounts(pk,{commitment:'finalized',
   dataSlice:{offset:176,length:16},filters:[{dataSize:443},{memcmp:{offset:48,bytes:MINT}}]
  });
  if(!Array.isArray(accounts)||accounts.length>60_000)throw fail(503,'Market index exceeds verified bounds');
  const now=clock(),recent=[],open=[];
  for(const {pubkey,account} of accounts){
   if(account.executable||!same(account.owner,pk)||account.data.length!==16)continue;
   const start=Number(account.data.readBigInt64LE(0))*1000,close=Number(account.data.readBigInt64LE(8))*1000;
   if(!Number.isSafeInteger(start)||!Number.isSafeInteger(close)||close<=start)continue;
   (start<=now&&now<close?open:recent).push({pubkey,close});
  }
  open.sort((a,b)=>a.close-b.close);recent.sort((a,b)=>b.close-a.close);
  const pinned=accounts.find(x=>x.pubkey.toBase58()==='JQZ278vorEvGgpneaGKseJSaQ6THUwxWzWurz1oPK4c');
  const keys=[...new Map([...(pinned?[pinned]:[]),...open.slice(0,70),...recent.slice(0,29)].map(({pubkey})=>[pubkey.toBase58(),pubkey])).values()];
  const full=keys.length?await connection.getMultipleAccountsInfo(keys,'finalized'):[];
  const rows=[];
  for(const [i,info] of full.entries()){
   if(!info||info.executable||!same(info.owner,pk)||info.data.length!==443)continue;
   let decoded;
   try{decoded=client.program.coder.accounts.decode('market',info.data);}catch{continue;}
   if(!same(decoded.collateralMint,mint))continue;
   const row=marketData(keys[i],decoded);if(row)rows.push(row);
  }
  dirUntil=clock()+15000;dir=rows.sort((a,b)=>Number(b.open)-Number(a.open)||b.close-a.close);
  return dir;
 }
 async function exactWallet(wallet,k){
  const keys=mints(k), token=ata(wallet,keys),snapshot=await balancesAt(wallet,keys);
  const amounts=keys.map((p,i)=>readAmount(snapshot.value[i],token[i],p,wallet));
  return {keys,token,amounts,missing:snapshot.value.filter(x=>!x).length,slot:snapshot.context.slot};
 }
 async function buildOrder(wallet,m,action,amount,minimum,blockhash){
  const keys=mints(m.k), token=ata(wallet,keys);
  const tx=new Transaction({feePayer:wallet,recentBlockhash:blockhash});
  tx.add(ComputeBudgetProgram.setComputeUnitLimit({units:1_400_000}));
  for(let i=0;i<keys.length;i++)tx.add(createAssociatedTokenAccountIdempotentInstruction(wallet,token[i],wallet,keys[i],TOKEN_PROGRAM_ID));
  if(action==='claim')tx.add(await client.ix.claimWinnings({signer:wallet,market:m.k,amount}));
  else tx.add(await client.ix.swap({signer:wallet,market:m.k,direction:action,amountIn:amount,minOutput:minimum,creatorAuthority:m.decoded.authority}));
  return tx;
 }
 function checkAction(action,m,amount,minimum){
  if(!actions.includes(action))throw fail(400,'Unsupported action');
  const path=routeAccounts(action,m.summary.winning);
  if(!path||(action==='claim'?!m.summary.resolved:!m.summary.open))throw fail(409,'Market is not accepting that action');
  if(action==='claim'&&amount!==minimum)throw fail(400,'Claim review must match the winning units');
  return path;
 }
 async function review(body){
  const wallet=address(body.wallet),m=await marketById(body.market),action=body.action,amount=raw(body.amount);
  const [input,output]=checkAction(action,m,amount,action==='claim'?amount:1n);
  const funds=await exactWallet(wallet,m.k);
  if(funds.amounts[input]<amount)throw fail(409,'Not enough test tokens for this amount');
  const sol=await connection.getBalance(wallet,'finalized');
  if(sol<5000)throw fail(409,'Devnet SOL for network and token-account fees is required');
  const head=await connection.getLatestBlockhashAndContext('confirmed');
  const h=head.value,ctx=Math.max(funds.slot,head.context.slot),started=clock();
  const tx=await buildOrder(wallet,m,action,amount,action==='claim'?amount:1n,h.blockhash);
  const simulated=await connection.simulateTransaction(new VersionedTransaction(tx.compileMessage()),{
   sigVerify:false,commitment:'confirmed',minContextSlot:ctx,accounts:{encoding:'base64',addresses:funds.token.map(x=>x.toBase58())}
  });
  if(simulated.value.err||simulated.value.accounts?.length!==3)throw fail(409,'The on-chain simulation rejected this order; no transaction was submitted');
  const simulationSlot=simulated.context?.slot;
  if(!Number.isSafeInteger(simulationSlot)||simulationSlot<ctx||!Number.isSafeInteger(funds.slot)||funds.slot<1)
   throw fail(409,'The simulation did not prove a fresh Devnet snapshot');
  const after=simulated.value.accounts.map((row,i)=>readAmount(row?{...row,data:Buffer.from(row.data[0],'base64'),owner:address(row.owner)}:null,funds.token[i],funds.keys[i],wallet));
  // Exact evidence of what the program moved. Fail closed on concurrent account changes.
  const effect=reconcile(funds.amounts,after,input,output,amount,1n);
  if(!effect)throw fail(409,'Simulation did not prove the exact wallet token movement');
  const received=BigInt(effect.received),minimum=action==='claim'?amount:received*99n/100n;
  if(action==='claim'&&received!==amount)throw fail(409,'Simulation did not prove one collateral unit per winning unit');
  if(minimum<1n||minimum>100000000n)throw fail(409,'Quoted output is outside this release’s bounds');
  const final=await buildOrder(wallet,m,action,amount,minimum,h.blockhash);
  const fee=await connection.getFeeForMessage(final.compileMessage(),'confirmed');
  if(!Number.isSafeInteger(fee.value)||fee.value<0)throw fail(409,'The network fee is no longer available. Review again.');
  const unitRent=funds.missing?await connection.getMinimumBalanceForRentExemption(165,'confirmed'):0;
  const rent=unitRent*funds.missing;
  if(!Number.isSafeInteger(rent)||rent<0||sol<rent+fee.value)throw fail(409,'Not enough Devnet SOL for the network fee and any new token accounts');
  const expiry=Math.min(started+30000,action==='claim'?Infinity:m.summary.close);
  if(clock()>=expiry)throw fail(409,'Review expired before it was returned');
  return {network:'devnet',program:PROGRAM,collateralMint:MINT,wallet:wallet.toBase58(),market:m.k.toBase58(),
   action,amount:toUnits(amount),minimum:toUnits(minimum),expected:effect.received,balanceSlot:funds.slot,simulationSlot,feeLamports:String(fee.value),rentLamports:String(rent),newTokenAccounts:funds.missing,
   sourceMint:funds.keys[input].toBase58(),destinationMint:funds.keys[output].toBase58(),blockhash:h.blockhash,lastValidBlockHeight:h.lastValidBlockHeight,expiry,
   transaction:final.serialize({requireAllSignatures:false,verifySignatures:false}).toString('base64')};
 }
 function signed(bytes){
  if(typeof bytes!=='string'||bytes.length>1744||!/^[A-Za-z0-9+/]+={0,2}$/.test(bytes))throw fail(400,'Invalid signed transaction');
  try{return Transaction.from(Buffer.from(bytes,'base64'));}catch{throw fail(400,'Invalid signed transaction');}
 }
 async function submit(body){
  const {quote,transaction}=body;
  if(!quote||quote.network!=='devnet'||quote.program!==PROGRAM||quote.collateralMint!==MINT||
    !Number.isSafeInteger(quote.expiry)||quote.expiry<=clock()||quote.expiry>clock()+32000)throw fail(409,'Devnet review expired or does not match');
  const wallet=address(quote.wallet),m=await marketById(quote.market),amount=raw(quote.amount),minimum=raw(quote.minimum);
  checkAction(quote.action,m,amount,minimum);
  address(quote.blockhash);
  const tx=signed(transaction),expected=await buildOrder(wallet,m,quote.action,amount,minimum,quote.blockhash);
  if(clock()>=quote.expiry||(quote.action!=='claim'&&clock()>=m.summary.close))throw fail(409,'The review or market closed; do not send');
  if(!tx.serializeMessage().equals(expected.serializeMessage())||tx.signatures.length!==1||!tx.verifySignatures()||!tx.signature)throw fail(400,'The wallet signature or exact reviewed order does not match');
  const signature=encode58(tx.signature);
  try{
   const returned=await connection.sendRawTransaction(tx.serialize(),{skipPreflight:false,preflightCommitment:'confirmed',maxRetries:0});
   return {network:'devnet',signature,explorer:explorer(signature),status:returned===signature?'submitted':'unverified'};
  }catch{return {network:'devnet',signature,explorer:explorer(signature),status:'unknown'};}
 }
 async function receipt(q){
  if(typeof q.signature!=='string'||!SIG.test(q.signature))throw fail(400,'Invalid Solana signature');
  const wallet=address(q.wallet),m=await marketById(q.market),amount=raw(q.amount),minimum=raw(q.minimum);
  const path=routeAccounts(q.action,m.summary.winning);
  if(!path||!actions.includes(q.action))throw fail(400,'Invalid receipt action');
  const tx=await connection.getTransaction(q.signature,{commitment:'finalized',maxSupportedTransactionVersion:0});
  // A missing finalized transaction is not proof it never landed. Even a
  // dead blockhash/null signature history may reflect a lagging or pruned RPC,
  // and the supplied blockhash/height has not been bound to a finalized message.
  // Keep the same pending signature; never release a new-order gate from absence.
  if(!tx)return {status:'pending',network:'devnet',signature:q.signature};
  return verifyFinalizedReceipt(q,tx,wallet,m,amount,minimum,path);
 }
 async function recoverReceipt(q){
  if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==3||
     !Object.hasOwn(q,'wallet')||!Object.hasOwn(q,'market')||!Object.hasOwn(q,'signature')||
     typeof q.signature!=='string'||!SIG.test(q.signature))throw fail(400,'Provide a wallet, market and Solana signature');
  const wallet=address(q.wallet),m=await marketById(q.market);
  const tx=await connection.getTransaction(q.signature,{commitment:'finalized',maxSupportedTransactionVersion:0});
  if(!tx)return {network:'devnet',status:'pending',signature:q.signature};
  const terms=readReceiptIntent(tx.transaction?.message,{wallet:q.wallet,program:PROGRAM});
  if(!terms)throw fail(409,'Signature is not an exact Senda Devnet order for this wallet and market');
  const path=routeAccounts(terms.action,m.summary.winning);
  if(!path||(terms.action==='claim'&&!m.summary.resolved))throw fail(409,'Signature is not an exact Senda Devnet order for this wallet and market');
  return verifyFinalizedReceipt({...q,...terms},tx,wallet,m,raw(terms.amount),raw(terms.minimum),path);
 }
 async function verifyFinalizedReceipt(q,tx,wallet,m,amount,minimum,path){
  if(!Number.isSafeInteger(tx.slot)||tx.slot<1||tx.transaction?.signatures?.length!==1)
   throw fail(409,'The exact transaction evidence is incomplete');
  const expected=await buildOrder(wallet,m,q.action,amount,minimum,tx.transaction.message.recentBlockhash);
  const expectedMsg=expected.compileMessage().serialize();
  if(tx.transaction.signatures[0]!==q.signature||!Buffer.from(tx.transaction.message.serialize()).equals(expectedMsg))throw fail(409,'Receipt does not match the exact wallet, market and order');
  const base={network:'devnet',slot:tx.slot,signature:q.signature,explorer:explorer(q.signature),action:q.action,amount:q.amount,minimum:q.minimum,wallet:q.wallet,market:q.market};
  const meta=tx.meta,unverified={...base,status:'unverified'};
  // RPC status metadata is optional. Only explicit null is success; require
  // a documented error representation before certifying an exact failure.
  if(!meta||!Object.hasOwn(meta,'err')||!Number.isSafeInteger(meta.fee)||meta.fee<0)return unverified;
  if(meta.err!==null){
   const hasError=typeof meta.err==='string'&&meta.err.length>0||
    meta.err&&typeof meta.err==='object'&&!Array.isArray(meta.err)&&Object.keys(meta.err).length>0;
   return hasError?{...base,status:'failed'}:unverified;
  }
  const keys=mints(m.k),token=ata(wallet,keys),accounts=expected.compileMessage().accountKeys;
  if(!Array.isArray(meta.preTokenBalances)||!Array.isArray(meta.postTokenBalances)||
     !Array.isArray(meta.preBalances)||!Array.isArray(meta.postBalances)||
     meta.preBalances.length!==accounts.length||meta.postBalances.length!==accounts.length)return unverified;
  const extracts=(rows,lamports,isPre)=>keys.map((p,i)=>{
   const ix=accounts.findIndex(k=>same(k,token[i]));
   if(ix<0)throw fail(409,'Expected account is missing');
   const found=rows.filter(x=>x?.accountIndex===ix);
   if(found.length>1)throw fail(409,'Ambiguous receipt token balances');
   const [row]=found;
   const funding=lamports[ix];
   if(!Number.isSafeInteger(funding)||funding<0)return null;
   // Each exact ATA is created idempotently in the rebuilt message. Missing
   // pre-recording is zero only when lamports prove no funded account existed.
   // The transaction cannot close an ATA, so even a zero post token amount
   // needs a positively funded account and an explicit recording.
   if(!row)return isPre&&funding===0?0n:null;
   if(funding===0||row.owner!==q.wallet||row.mint!==p.toBase58()||
      row.programId!==TOKEN_PROGRAM_ID.toBase58()||row.uiTokenAmount?.decimals!==6||
      typeof row.uiTokenAmount?.amount!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(row.uiTokenAmount.amount))
     return null;
   const value=BigInt(row.uiTokenAmount.amount);
   return value<=(1n<<64n)-1n?value:null;
  });
  const before=extracts(meta.preTokenBalances,meta.preBalances,true);
  const after=extracts(meta.postTokenBalances,meta.postBalances,false);
  if(before.includes(null)||after.includes(null))return unverified;
  const matches=reconcile(before,after,...path,amount,minimum);
  return matches&&(q.action!=='claim'||matches.received===q.amount)?{...base,status:'finalized',...matches,feeLamports:String(tx.meta.fee)}:{...base,status:'unverified'};
 }
 return async function handle(method,op,q={},body={}){
  await guard();
  if(method==='GET'&&op==='catalog')return {network:'devnet',program:PROGRAM,collateralMint:MINT,markets:(await directory()).slice(0,100)};
  if(method==='GET'&&op==='market')return {network:'devnet',program:PROGRAM,collateralMint:MINT,markets:[(await marketById(q.market)).summary]};
  if(method==='GET'&&op==='position'){
   const wallet=address(q.wallet),m=await marketById(q.market),b=await exactWallet(wallet,m.k);
   return {network:'devnet',wallet:q.wallet,market:m.summary,slot:b.slot,balances:b.amounts.map(toUnits),solLamports:String(await connection.getBalance(wallet,'finalized'))};
  }
  if(method==='GET'&&op==='portfolio'){
   const wallet=address(q.wallet);
   if(q.markets!==undefined&&(typeof q.markets!=='string'||q.markets.length>16*45))throw fail(400,'Provide up to 16 market addresses');
   const ids=[...new Set(q.markets?.split(',')??[])].map(address);
   if(ids.length>16)throw fail(400,'Provide up to 16 market addresses');
   const [directoryResult,snapshot]=await Promise.all([
    directory().catch(()=>null),connection.getParsedTokenAccountsByOwner(wallet,{programId:TOKEN_PROGRAM_ID},'finalized')
   ]);
   const rows=new Map((directoryResult??[]).map(m=>[m.id,m]));
   const tokens=new Map(snapshot.value.map(x=>[x.pubkey.toBase58(),x.account.data.parsed.info]));
   const balance=k=>{
    const token=tokens.get(getAssociatedTokenAddressSync(k,wallet).toBase58());
    return token?.owner===q.wallet&&token.state!=='frozen'&&token.mint===k.toBase58()&&/^\d+$/.test(token.tokenAmount?.amount)?token.tokenAmount.amount:'0';
   };
   const holdings=k=>({yes:balance(client.yesMint(k)),no:balance(client.noMint(k))});
   const outside=ids.filter(k=>!rows.has(k.toBase58())).map(k=>({id:k.toBase58(),...holdings(k)})).filter(x=>x.yes!=='0'||x.no!=='0');
   const recovered=await Promise.all(outside.map(async x=>{try{return {...x,market:(await marketById(x.id)).summary};}catch{return {...x,market:null};}}));
   const current=[...rows.values()].map(m=>({market:m,...holdings(address(m.id))})).filter(x=>x.yes!=='0'||x.no!=='0');
   return {network:'devnet',wallet:q.wallet,slot:snapshot.context.slot,collateral:balance(mint),
    directoryAvailable:directoryResult!==null,unverifiedMarkets:recovered.filter(x=>!x.market).map(x=>x.id),positions:[...recovered.filter(x=>x.market),...current]};
  }
  if(method==='POST'&&op==='receipt')return receipt(body);
  if(method==='POST'&&op==='recoverReceipt')return recoverReceipt(body);
  if(!enabled())throw fail(403,'Devnet wallet execution is disabled');
  if(method==='POST'&&op==='quote')return review(body);
  if(method==='POST'&&op==='submit')return submit(body);
  throw fail(405,'Unknown native operation');
 };
}
const native=createNative();
export const readNativeMarkets=id=>native('GET',id?'market':'catalog',id?{market:id}:{});
export default async function api(req,res){
 res.setHeader('Cache-Control','no-store');
 try{
  if(!['GET','POST'].includes(req.method))throw fail(405,'Unsupported method');
  const op=req.query?.op;
  if(!['catalog','market','position','portfolio','quote','submit','receipt','recoverReceipt'].includes(op))throw fail(400,'Unknown operation');
  if(req.method==='POST'&&Number(req.headers?.['content-length'])>7500)throw fail(413,'Request too large');
  const body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(JSON.stringify(body).length>7500)throw fail(413,'Request too large');
  return res.json(await native(req.method,op,req.query,body));
 }catch(e){
  const status=Number.isInteger(e.status)?e.status:e instanceof SyntaxError?400:503;
  return res.status(status).json({error:status===503&&e.status!==503?'Devnet RPC or market unavailable':String(e.message).slice(0,180)});
 }
}
