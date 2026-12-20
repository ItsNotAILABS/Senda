import test from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";
import { transferCheckedData } from "../src/lib/spl-instructions.mjs";
import { findVerifiedUsdcRequestPayment } from "../src/lib/solana-pay-request-lookup.mjs";

const req={recipient:"fixture owner",recipientAta:"fixture ATA",mint:"fixture mint",reference:"fixture reference",cents:123};
const sig="5".repeat(88);
const amount=1_230_000n;
function receipt() {
 return {
  transaction:{
   signatures:[sig],
   message:{
    // One signer; mint, program and reference are read-only unsigned keys.
    header:{numRequiredSignatures:1,numReadonlyUnsignedAccounts:3},
    accountKeys:["fixture payer","fixture source",req.recipientAta,req.mint,"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",req.reference],
    instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:bs58.encode(transferCheckedData(amount,6))}],
   },
  },
  meta:{err:null,preTokenBalances:[],postTokenBalances:[{accountIndex:2,owner:req.recipient,mint:req.mint,uiTokenAmount:{amount:String(amount),decimals:6}}]},
 };
}
function check(tx, candidates=[{err:null,signature:sig}]){
 return findVerifiedUsdcRequestPayment(async(method,params)=>{
  if(method==="getSignaturesForAddress"){assert.deepEqual(params,[req.reference,{limit:10,commitment:"finalized"}]);return candidates;}
  assert.equal(method,"getTransaction");
  assert.deepEqual(params,[sig,{encoding:"json",commitment:"finalized",maxSupportedTransactionVersion:0}]);
  return tx;
 },req);
}
test("checkout is paid only by exact finalized, reference-bound USDC transfer",async()=>{
 assert.deepEqual(await check(receipt()),{paid:true,reason:"Finalized payment verified.",signature:sig});
});
const negative={
 "reference absent from transfer":t=>t.transaction.message.instructions[0].accounts.pop(),
 "reference writable":t=>{t.transaction.message.header.numReadonlyUnsignedAccounts=0;},
 "reference appears on only an earlier instruction":t=>t.transaction.message.instructions.push({programIdIndex:4,accounts:[1,3,2,0,3],data:bs58.encode(transferCheckedData(amount,6))}),
 "unknown or errored transaction result":t=>delete t.meta.err,
 "wrong immutable transaction signature":t=>t.transaction.signatures[0]="6".repeat(88),
 "destination metadata mismatch":t=>t.meta.postTokenBalances[0].owner="different wallet",
 "wrong instructed amount":t=>{t.transaction.message.instructions[0].data=bs58.encode(transferCheckedData(amount+1n,6));},
 "balance delta too small":t=>t.meta.preTokenBalances.push({...t.meta.postTokenBalances[0],uiTokenAmount:{amount:"1",decimals:6}}),
 "malformed balance amount":t=>t.meta.postTokenBalances[0].uiTokenAmount.amount="not an integer",
 "missing pre balance array":t=>delete t.meta.preTokenBalances,
 "duplicate destination meta":t=>t.meta.postTokenBalances.push(t.meta.postTokenBalances[0]),
};
for(const [name,change] of Object.entries(negative)){
 test(name+" cannot show paid",async()=>{const t=receipt();change(t);assert.equal((await check(t)).paid,false);});
}
test("raw SPL Transfer is accepted when exact receipt binds USDC, recipient and reference",async()=>{
 const t=receipt();const data=new Uint8Array(9);data[0]=3;new DataView(data.buffer).setBigUint64(1,amount,true);
 t.transaction.message.instructions[0].accounts=[1,2,0,5];t.transaction.message.instructions[0].data=bs58.encode(data);
 assert.equal((await check(t)).paid,true);
});
test("failed or missing signatures never reach a paid result",async()=>{
 const t=receipt();
 for(const rows of [null,[],[{err:{x:1},signature:sig}],[{err:null,signature:"wrong"}]])assert.equal((await check(t,rows)).paid,false);
});
