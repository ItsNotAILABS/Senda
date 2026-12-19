/** Private Solana receipt observation. No quote, signing or submission capability. */
import {getSql} from "@/lib/db";
import {chainOutcome} from "@/lib/liquify-execution-core.mjs";
import {readReceiptHistoryEvidence} from "@/lib/liquify-history-store.mjs";
import {reconcileLiquifySettlement,assessObservedMinimum} from "@/lib/liquify-settlement.mjs";
export type Receipt={status:"pending"|"confirmed"|"finalized"|"failed";signature:string;slot:number|null;
 router:string;providerState:string;inputMint:string;outputMint:string;inputRaw:string;
 quotedOutputRaw:string;providerOutputRaw:string|null;network:"mainnet-beta";observedAt:string;
 minimumOutputRaw:string|null;settlement:{state:"unavailable"|"observed"|"below-minimum";
 inputSpentRaw:string|null;outputReceivedRaw:string|null;slot:number|null;source:string|null;reason:string};
 explorer:string;warning:string};
function rpcUrl(){
 const value=process.env.SENDA_SOLANA_RPC_URL||"";
 let u:URL;
 try{u=new URL(value);}catch{throw Error("Solana RPC URL missing")}
 if(u.protocol!=="https:"||!u.hostname||u.username||u.password||u.hash)
 throw Error("Invalid production Solana RPC URL");
 return u.toString();
}
async function rpc(method:string,params:unknown[]){
 const res=await fetch(rpcUrl(),{method:"POST",redirect:"error",signal:AbortSignal.timeout(9000),
  headers:{"content-type":"application/json"},
  body:JSON.stringify({jsonrpc:"2.0",id:1,method,params})});
 if(!res.ok)throw Error("Solana RPC unavailable");
 const obj=await res.json() as {error?:unknown;result?:unknown};
 if(obj.error||!("result" in obj))throw Error("Solana RPC returned no confirmed evidence");
 return obj.result;
}
export async function observeReceipt(userId:string,requestId:string,{historyRecheck=false}={}):Promise<Receipt>{
 const sql=await getSql();
 const rows=await sql.query<{
  owner:string;signature:string;status:Receipt["status"];slot:number|string|null;
  provider_state:string;router:string;input_mint:string;output_mint:string;
  input_raw:string;quoted_output_raw:string;provider_output_raw:string|null;
  minimum_output_raw:string|null;actual_input_raw:string|null;actual_output_raw:string|null;
  settlement_slot:number|string|null;settlement_source:string|null;
 }>("SELECT owner,signature,status,slot,provider_state,router,input_mint,output_mint,input_raw,quoted_output_raw,provider_output_raw,minimum_output_raw,actual_input_raw,actual_output_raw,settlement_slot,settlement_source FROM liquify_execution WHERE request_id=$1 AND user_id=$2",
 [requestId,userId]);
 const entry=rows[0];
 if(!entry)throw Error("No receipt for this account and order");
 const historyEvidence=historyRecheck?await readReceiptHistoryEvidence(rpc,{
  request_id:requestId,signature:entry.signature,status:entry.status,slot:entry.slot
 }):null;
 let status=entry.status,slot=entry.slot==null?null:Number(entry.slot);
 if(status!=="finalized"&&status!=="failed"){
  try{
   const result=historyEvidence??await rpc("getSignatureStatuses",[[entry.signature],{searchTransactionHistory:true}]) as {value?:Array<{err:unknown;confirmationStatus?:string|null;slot:number}|null>};
   if(Array.isArray(result?.value)&&result.value.length===1){
    const next=chainOutcome(result.value[0]);
    if(next.status!=="pending"&&(next.status==="failed"||next.status==="finalized"||status==="pending")){
     const updated=await sql.query<{status:Receipt["status"];slot:number|string|null}>(
      "UPDATE liquify_execution SET status=$1,slot=$2,checked_at=now() WHERE request_id=$3 AND user_id=$4 AND status NOT IN ('finalized','failed') RETURNING status,slot",
      [next.status,next.slot,requestId,userId]);
     if(updated.length){status=updated[0].status;slot=updated[0].slot==null?null:Number(updated[0].slot);}
    }
   }
  }catch{/* RPC/DB transport uncertainty never becomes proof of success or failure. */}
 }
 let actualInput=entry.actual_input_raw,actualOutput=entry.actual_output_raw;
 let evidenceSlot=entry.settlement_slot==null?null:Number(entry.settlement_slot);
 let source=entry.settlement_source;
 let reason=source?"NET_WALLET_SPL_TOKEN_DELTAS":"NO_FINALIZED_SPL_SETTLEMENT_EVIDENCE";
 if(status==="finalized"&&!source){
  try{
   const tx=await rpc("getTransaction",[entry.signature,{encoding:"jsonParsed",commitment:"finalized",maxSupportedTransactionVersion:0}]);
   const evidence=reconcileLiquifySettlement({
    owner:entry.owner,signature:entry.signature,inputMint:entry.input_mint,outputMint:entry.output_mint
   },tx);
   reason=evidence.reason;
   if(evidence.state==="observed"&&evidence.slot===slot){
    const stored=await sql.query<{
      actual_input_raw:string;actual_output_raw:string;settlement_slot:number|string;settlement_source:string
    }>("UPDATE liquify_execution SET actual_input_raw=$1,actual_output_raw=$2,settlement_slot=$3,settlement_source=$4,settlement_observed_at=now(),checked_at=now() WHERE request_id=$5 AND user_id=$6 AND status='finalized' AND settlement_source IS NULL RETURNING actual_input_raw,actual_output_raw,settlement_slot,settlement_source",
     [evidence.inputSpentRaw,evidence.outputReceivedRaw,evidence.slot,"spl-token-delta-v1",requestId,userId]);
    if(stored.length){
     actualInput=stored[0].actual_input_raw;actualOutput=stored[0].actual_output_raw;
     evidenceSlot=Number(stored[0].settlement_slot);source=stored[0].settlement_source;
    }
   }else if(evidence.state==="observed")reason="TRANSACTION_SLOT_MISMATCH";
  }catch{/* A missing RPC or incomplete transaction must not become an invented fill. */}
 }
 const settlementVerified=Boolean(source)&&actualInput!=null&&actualOutput!=null&&
  evidenceSlot!=null&&slot===evidenceSlot&&status==="finalized";
 const belowMinimum=settlementVerified&&assessObservedMinimum(actualOutput,entry.minimum_output_raw)==="below-minimum";
 const settlementState:Receipt["settlement"]["state"] = settlementVerified?
  (belowMinimum?"below-minimum":"observed"):"unavailable";
 const warning=belowMinimum?"Observed net wallet output is below the user minimum. Review the signed transaction and token balances.":
  status==="pending"?"Submission or broadcast outcome uncertain. Check chain status before trying again.":
  status==="failed"?"Transaction failed on-chain. Verify the explorer before attempting a new order.":
  status!=="finalized"?"Transaction observed, but not finalized; token settlement is not certified.":
  !settlementVerified?"Transaction finalized. Exact wallet token settlement could not yet be established.":
  "Finalized transaction; amounts are observed net wallet SPL token changes, not indicative Jupiter quotes.";
 return {status,signature:entry.signature,slot,router:entry.router,
  providerState:entry.provider_state,inputMint:entry.input_mint,outputMint:entry.output_mint,
  inputRaw:entry.input_raw,quotedOutputRaw:entry.quoted_output_raw,providerOutputRaw:entry.provider_output_raw,
  minimumOutputRaw:entry.minimum_output_raw,
  settlement:{state:settlementState,inputSpentRaw:actualInput,outputReceivedRaw:actualOutput,
   slot:settlementVerified?evidenceSlot:null,source:settlementVerified?source:null,reason:settlementVerified?reason:"NO_VERIFIABLE_FINALIZED_TOKEN_SETTLEMENT"},network:"mainnet-beta",observedAt:new Date().toISOString(),
  explorer:"https://solscan.io/tx/"+entry.signature,warning};
}
