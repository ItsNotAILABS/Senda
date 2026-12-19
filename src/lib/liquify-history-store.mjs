/** Account-scoped history. Callers must supply the session subject, never request data. */
const RECEIPT_ID=/^[A-Za-z0-9_.:-]{8,150}$/;
const SIGNATURE=/^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const STATUSES=new Set(["pending","confirmed","finalized","failed"]);
const MAINNET_GENESIS="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2d";
export const HISTORY_LIMIT=12;
function requireSubject(subject){
 if(typeof subject!=="string"||!subject.trim()||subject==="dev-user"||subject.length>160)
  throw Error("A verified account is required");
}
function validReceipt(row){
 return row&&typeof row.request_id==="string"&&RECEIPT_ID.test(row.request_id)&&
   typeof row.signature==="string"&&SIGNATURE.test(row.signature)&&STATUSES.has(row.status);
}
export function receiptHistoryEnabled(env){
 return env.SENDA_LIQUIFY_RECEIPT_HISTORY_ENABLED==="true"&&
   !!env.DATABASE_URL?.trim()&&env.VITE_AUTH_ENABLED!=="false";
}
export async function listReceiptHistory(query,subject){
 requireSubject(subject);
 const rows=await query(
  "SELECT request_id,signature,status,created_at FROM liquify_execution WHERE user_id=$1 AND network='mainnet-beta' ORDER BY created_at DESC,request_id DESC LIMIT 12",
  [subject]);
 return rows.slice(0,HISTORY_LIMIT).flatMap(row=>{
  if(!validReceipt(row))return [];
  const at=new Date(row.created_at);
  if(!Number.isFinite(at.getTime()))return [];
  return [{requestId:row.request_id,signature:row.signature,recordedStatus:row.status,createdAt:at.toISOString()}];
 });
}
export async function findReceiptForSubject(query,subject,requestId){
 requireSubject(subject);
 if(typeof requestId!=="string"||!RECEIPT_ID.test(requestId))throw Error("Invalid receipt request");
 const rows=await query(
  "SELECT request_id,signature,status,slot FROM liquify_execution WHERE user_id=$1 AND request_id=$2 AND network='mainnet-beta'",
  [subject,requestId]);
 const row=rows[0];
 if(!validReceipt(row))throw Error("No receipt for this account and order");
 return row;
}
/** A newly exposed recovery lane never rechecks a different cluster or blesses stale terminal states. */
export async function readReceiptHistoryEvidence(rpc,entry){
 if(!validReceipt(entry))throw Error("Invalid recorded receipt");
 if(await rpc("getGenesisHash",[])!==MAINNET_GENESIS)throw Error("Mainnet RPC could not be verified");
 const status=await rpc("getSignatureStatuses",[[entry.signature],{searchTransactionHistory:true}]);
 if(!status||!Array.isArray(status.value)||status.value.length!==1)throw Error("Chain status unavailable");
 const v=status.value[0];
 const terminal=entry.status==="finalized"||entry.status==="failed";
 if(terminal&&(!v||v.confirmationStatus!=="finalized"||!Number.isSafeInteger(v.slot)||
   v.slot<=0||Number(entry.slot)!==v.slot||(entry.status==="failed"?v.err==null:v.err!==null)))
  throw Error("Recorded outcome not corroborated at finality. Do not repeat the order.");
 // This lane is safe even before the separate finality-only classification patch merges.
 if(v?.err!=null&&v.confirmationStatus!=="finalized")return {value:[null]};
 return status;
}
