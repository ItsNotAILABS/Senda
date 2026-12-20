/** Read-only Solana SPL-token delta reconciliation for a single wallet and mint pair.
 * Exact integer arithmetic. Wrapped SOL may appear as SPL tokens; never treat
 * native lamport deltas as trade amounts (fees/rent/account creation confound them).
 */
const BASE58=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const AMOUNT=/^(0|[1-9][0-9]*)$/;
const U64=(1n<<64n)-1n;
const validRaw=x=>typeof x==="string"&&AMOUNT.test(x)&&BigInt(x)<=U64;
const unavailable=(reason,more={})=>({state:"unavailable",reason,inputSpentRaw:null,outputReceivedRaw:null,...more});
function balances(meta,owner,mint){
 if(!Array.isArray(meta.preTokenBalances)||!Array.isArray(meta.postTokenBalances))return null;
 const accountBalances=new Map();
 for(const [side,rows] of [["pre",meta.preTokenBalances],["post",meta.postTokenBalances]]){
  for(const row of rows){
   if(!row||row.mint!==mint||row.owner!==owner)continue;
   const index=row.accountIndex,amount=row.uiTokenAmount?.amount;
   if(!Number.isSafeInteger(index)||index<0||!validRaw(amount))return null;
   let previous=accountBalances.get(index);
   if(!previous){previous={pre:null,post:null};accountBalances.set(index,previous);}
   if(previous[side]!==null)return null; // duplicate accountIndex => ambiguous
   previous[side]=BigInt(amount);
  }
 }
 if(!accountBalances.size)return null;
 let before=0n,after=0n;
 for(const v of accountBalances.values()){before+=v.pre??0n;after+=v.post??0n;}
 return {before,after};
}
/** getTransaction signature + exact owner/mint SPL token account deltas. */
export function reconcileLiquifySettlement(context,tx){
 if(!context||!BASE58.test(context.owner||"")||!BASE58.test(context.inputMint||"")||
 !BASE58.test(context.outputMint||"")||context.inputMint===context.outputMint||
 typeof context.signature!=="string"||context.signature.length<80)
 throw Error("LIQUIFY_SETTLEMENT_INVALID_CONTEXT");
 if(!tx)return unavailable("TRANSACTION_NOT_AVAILABLE");
 if(!Number.isSafeInteger(tx.slot)||tx.slot<=0||
 tx.transaction?.signatures?.[0]!==context.signature)
 return unavailable("TRANSACTION_SIGNATURE_OR_SLOT_MISMATCH");
 if(!tx.meta||tx.meta.err!==null)return unavailable("TRANSACTION_FAILED_OR_META_UNAVAILABLE");
 const input=balances(tx.meta,context.owner,context.inputMint);
 const output=balances(tx.meta,context.owner,context.outputMint);
 if(!input||!output)return unavailable("OWNER_TOKEN_BALANCE_EVIDENCE_INCOMPLETE",{slot:tx.slot});
 const spent=input.before-input.after,received=output.after-output.before;
 if(spent<=0n||received<=0n)return unavailable("TOKEN_DELTAS_NOT_A_POSITIVE_SWAP",{slot:tx.slot});
 return {state:"observed",reason:"NET_WALLET_SPL_TOKEN_DELTAS",
 inputSpentRaw:spent.toString(),outputReceivedRaw:received.toString(),slot:tx.slot};
}

/** A posted quote is not proof a user's minimum was met.
 * Only compare after an independently observed SPL output amount exists.
 */
export function assessObservedMinimum(actualOutputRaw,minimumOutputRaw){
 if(actualOutputRaw==null || minimumOutputRaw==null)return "not-assessable";
 if(!validRaw(actualOutputRaw)||!validRaw(minimumOutputRaw))return "not-assessable";
 return BigInt(actualOutputRaw)<BigInt(minimumOutputRaw)?"below-minimum":"met";
}
