import test from "node:test";import assert from "node:assert/strict";
import {reconcileLiquifySettlement as reconcile,assessObservedMinimum} from "../src/lib/liquify-settlement.mjs";
const owner="6".repeat(44),inputMint="So11111111111111111111111111111111111111112";
const outputMint="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const signature="3".repeat(88),ctx={owner,inputMint,outputMint,signature};
const b=(accountIndex,mint,amount,who=owner)=>({accountIndex,mint,owner:who,uiTokenAmount:{amount}});
function tx(pre,post,props={}){return {slot:456,transaction:{signatures:[signature]},meta:{err:null,preTokenBalances:pre,postTokenBalances:post},...props};}
test("exact owner SPL deltas aggregate multiple token accounts beyond JS safe integer precision",()=>{
 const pre=[b(4,inputMint,"9007199254741993"),b(5,inputMint,"700"),b(7,outputMint,"10")];
 const post=[b(4,inputMint,"9007199254740993"),b(5,inputMint,"700"),b(7,outputMint,"123466")];
 assert.deepEqual(reconcile(ctx,tx(pre,post)),{state:"observed",reason:"NET_WALLET_SPL_TOKEN_DELTAS",inputSpentRaw:"1000",outputReceivedRaw:"123456",slot:456});
});
test("new/closed token accounts count missing opposite-side balance as zero",()=>{
 const x=reconcile(ctx,tx([b(2,inputMint,"1000")],[b(7,outputMint,"980")]));
 assert.equal(x.inputSpentRaw,"1000");assert.equal(x.outputReceivedRaw,"980");
});
test("wrong signer/owner and missing transaction never imply settled output",()=>{
 assert.equal(reconcile(ctx,tx([b(2,inputMint,"1000")],[b(7,outputMint,"980","8".repeat(44))])).state,"unavailable");
 assert.equal(reconcile(ctx,tx([b(2,inputMint,"1000")],[b(7,outputMint,"980")],{transaction:{signatures:["4".repeat(88)]}})).reason,"TRANSACTION_SIGNATURE_OR_SLOT_MISMATCH");
 assert.equal(reconcile(ctx,null).reason,"TRANSACTION_NOT_AVAILABLE");
});
test("rejects duplicate token evidence, malformed values, failed tx and reverse movement",()=>{
 const good=[b(2,inputMint,"1000"),b(7,outputMint,"1")];
 assert.equal(reconcile(ctx,tx([...good,good[0]],[b(2,inputMint,"500"),b(7,outputMint,"501")])).state,"unavailable");
 assert.equal(reconcile(ctx,tx([b(2,inputMint,"-1"),good[1]],[b(7,outputMint,"300")])).state,"unavailable");
 assert.equal(reconcile(ctx,tx(good,[b(2,inputMint,"1200"),b(7,outputMint,"501")])).state,"unavailable");
 assert.equal(reconcile(ctx,tx(good,good,{meta:{err:{InstructionError:[1,"Custom"]},preTokenBalances:good,postTokenBalances:good}})).reason,"TRANSACTION_FAILED_OR_META_UNAVAILABLE");
});

test("assess observed integer output against the user's minimum without using indicative quotes",()=>{
 assert.equal(assessObservedMinimum("999","1000"),"below-minimum");
 assert.equal(assessObservedMinimum("1000","1000"),"met");
 assert.equal(assessObservedMinimum("1001","1000"),"met");
 assert.equal(assessObservedMinimum(null,"1000"),"not-assessable");
 assert.equal(assessObservedMinimum("1",null),"not-assessable");
 assert.equal(assessObservedMinimum("NaN","1000"),"not-assessable");
 assert.equal(assessObservedMinimum("18446744073709551616","1000"),"not-assessable");
});
