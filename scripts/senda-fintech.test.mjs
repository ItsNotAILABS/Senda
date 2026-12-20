import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {USDC,decode58,validatePayment,verifyPayment,walletBalance,riskExposure,treasuryAllocation,releaseCatalog,verifyArtifact,perpDepth,pathCatalog} from '../services/senda-gateway/fintech.mjs';
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encode(b){let n=BigInt('0x'+b.toString('hex')),s='';while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const v of b){if(v!==0)break;s='1'+s;}return s;}
const key=n=>encode(Buffer.alloc(32,n)),sig=encode(Buffer.alloc(64,7));
const terms={signature:sig,recipient:key(6),reference:key(8),cents:100};
function fixture(){
 const data=Buffer.alloc(10);data[0]=12;data.writeBigUInt64LE(1000000n,1);data[9]=6;
 return {slot:42,transaction:{signatures:[sig],message:{accountKeys:[key(1),key(2),key(3),USDC,'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',terms.reference],header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:3},instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:encode(data)}]}},meta:{err:null,preTokenBalances:[{accountIndex:2,owner:terms.recipient,mint:USDC,uiTokenAmount:{amount:'10',decimals:6}}],postTokenBalances:[{accountIndex:2,owner:terms.recipient,mint:USDC,uiTokenAmount:{amount:'1000010',decimals:6}}]}};
}
test('direct finalized transfer evidence matches exact amount and reference',()=>{
 assert.equal(decode58(sig,64).length,64);assert.equal(verifyPayment(fixture(),terms).status,'finalized-transfer-matched');
 assert.equal(verifyPayment(fixture(),terms).invoiceCredited,false);
 assert.equal(verifyPayment(null,terms).status,'not-found-at-finality');
 assert.equal(verifyPayment(fixture(),{...terms,cents:101}).status,'terms-not-matched');
 assert.equal(verifyPayment(fixture(),{...terms,reference:key(9)}).status,'terms-not-matched');
 const tx=fixture();tx.transaction.message.instructions.push(tx.transaction.message.instructions[0]);assert.equal(verifyPayment(tx,terms).status,'terms-not-matched');
 const failed=fixture();failed.meta.err={InstructionError:[0,'Custom']};assert.equal(verifyPayment(failed,terms).status,'failed');
 assert.throws(()=>validatePayment({...terms,recipient:'1'.repeat(33)}));
});
test('wallet balance requires mainnet genesis and exact safe units',async()=>{
 const env={SENDA_FINTECH_SOLANA_RPC:'https://rpc.example'};
 const request=async(_,o)=>{const q=JSON.parse(o.body);return Response.json({jsonrpc:'2.0',id:q.id,result:q.method==='getGenesisHash'?'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':{context:{slot:4},value:123}});};
 assert.equal((await walletBalance({address:key(1)},{env,request})).lamports,'123');
 await assert.rejects(walletBalance({address:key(1)},{env,request:async(_,o)=>Response.json({jsonrpc:'2.0',id:JSON.parse(o.body).id,result:'wrong'})}),/cluster mismatch/);
});
test('treasury and risk use integer math',()=>{
 assert.equal(riskExposure({collateralCents:100,notionalCents:300,adverseMoveBps:5000}).remainingCollateralCents,'-50');
 assert.equal(treasuryAllocation({amountCents:101,reserveBps:3333,operatingBps:3333}).remainderCents,'35');
 assert.throws(()=>riskExposure({collateralCents:0,notionalCents:100,adverseMoveBps:1}));
});
test('artifact hash checks bytes without running them',async()=>{
 const bytes=Buffer.from('0061736d01000000','hex'),sha256=createHash('sha256').update(bytes).digest('hex');
 const env={SENDA_COMPUTE_ORIGIN:'https://compute.example',SENDA_COMPUTE_PROGRAM:key(1)};
 const request=async url=>url.pathname==='/v1/services'?Response.json([{service:key(2),program:key(1),abi:'serviceonsolana/i32/v1',sha256}]):new Response(bytes);
 const r=await verifyArtifact({service:key(2),sha256},{env,request});assert.equal(r.artifactVerified,true);assert.equal(r.chainVerified,false);
 await assert.rejects(verifyArtifact({service:key(2),sha256},{env,request:async url=>url.pathname==='/v1/services'?request(url):new Response('wrong')}),/integrity/);
});
test('perp reference book rejects stale data and never grants execution',async()=>{
 const env={SENDA_CYBER_ENABLED:'true',SENDA_CYBER_KEY:'fixture',SENDA_CYBER_ORIGIN:'https://cyber.example'},now=1800000000000;
 const request=async()=>Response.json({coin:'SOL',time:now,levels:[[{px:'100.01',sz:'1.0',n:1}],[]]});
 assert.equal((await perpDepth({coin:'SOL'},{env,request,now})).executionEnabled,false);
 await assert.rejects(perpDepth({coin:'SOL'},{env,request,now:now+31000}),/stale/);
});
test('path market registry requires pool conservation',async()=>{
 const env={SENDA_PATH_ORIGIN:'https://paths.example',SENDA_PATH_PROGRAM:key(1)};
 const m={address:key(2),mode:0,state:0,start:100,interval:120,total:'2',pools:['2',...Array(8).fill('0')]};
 const request=async()=>Response.json({network:'devnet',program:key(1),slot:1,markets:[m]});
 assert.equal((await pathCatalog({env,request})).independentlyVerified,false);
 m.total='3';await assert.rejects(pathCatalog({env,request}),/Pool mismatch/);
});
