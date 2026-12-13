/** SENDA Liquify /order -> wallet signature -> one-shot /execute -> chain receipt.
 * OFF by default. Existing Jupiter trades are untouched. NEVER stores signed bytes.
 */
import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {MessageV0,VersionedTransaction} from "@solana/web3.js";
import nacl from "tweetnacl";
import bs58 from "bs58";
import {createHash} from "node:crypto";
import {authMiddleware} from "@/lib/auth/middleware";
import {getSql} from "@/lib/db";
import {assertIntent,assertOrder,hashBytes,makeTicket,readTicket,chainOutcome,providerOutcome} from "@/lib/liquify-execution-core.mjs";
const mint=z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
const raw=z.string().regex(/^[1-9][0-9]{0,19}$/);
const intent=z.object({owner:mint,inputMint:mint,outputMint:mint,amount:raw,
 slippageBps:z.number().int().min(1).max(100),minimumOut:raw.optional()});
const execution=z.object({ticket:z.string().min(20).max(4000),
 signedTransaction:z.string().min(100).max(150000)});
const receiptInput=z.object({ticket:z.string().min(20).max(4000)});
const receiptHistoryInput=z.object({limit:z.number().int().min(1).max(25).default(12)});
const receiptByIdInput=z.object({requestId:z.string().regex(/^[A-Za-z0-9_.:-]{8,150}$/)});

type Receipt={status:"pending"|"confirmed"|"finalized"|"failed";signature:string;slot:number|null;
 router:string;providerState:string;inputMint:string;outputMint:string;inputRaw:string;
 quotedOutputRaw:string;providerOutputRaw:string|null;network:"mainnet-beta";observedAt:string;
 explorer:string;warning:string};
type PrepareResponse={ticket:string;transaction:string;requestId:string;owner:string;router:string;
 inputMint:string;outputMint:string;inputRaw:string;quotedOutputRaw:string;
 feeBps:number;expiresAt:number;network:"mainnet-beta";note:string};

function enabled(){
 return process.env.SENDA_LIQUIFY_EXECUTION_ENABLED==="true"&&
 Boolean(process.env.DATABASE_URL?.trim())&&
 Boolean(process.env.SENDA_JUPITER_API_KEY?.trim())&&
 /^[0-9a-f]{64,}$/i.test(process.env.SENDA_LIQUIFY_TICKET_SECRET||"")&&
 Boolean(process.env.SENDA_SOLANA_RPC_URL?.trim());
}
function ensureEnabled(){
 if(!enabled())throw Error("Liquify execution unavailable: database, wallet, API and security gates must be configured.");
}
function secret(){return process.env.SENDA_LIQUIFY_TICKET_SECRET!}
function receiptEnabled(){return Boolean(process.env.DATABASE_URL?.trim()) && /^[0-9a-f]{64,}$/i.test(secret()||"") && Boolean(process.env.SENDA_SOLANA_RPC_URL?.trim());}
const allZero=(bytes:Uint8Array)=>bytes.every(b=>b===0);
function decodeTx(b64:string){
 let bytes:Buffer;
 try{bytes=Buffer.from(b64,"base64");}catch{throw Error("Invalid signed transaction encoding");}
 if(bytes.length<100||bytes.length>100000||
 Buffer.from(bytes).toString("base64").replace(/=+$/,"")!==b64.replace(/=+$/,""))
 throw Error("Invalid transaction length or encoding");
 let tx:VersionedTransaction;
 try{tx=VersionedTransaction.deserialize(bytes);}catch{throw Error("Unsupported Jupiter transaction");}
 if(tx.version!==0||!(tx.message instanceof MessageV0))throw Error("Only v0 Jupiter transactions are supported by this wallet lane");
 return tx;
}
function inspectSigners(tx:VersionedTransaction,owner:string,requireOwnerSignature:boolean){
 const msg=tx.message.serialize();
 const n=tx.message.header.numRequiredSignatures;
 if(!(tx.message instanceof MessageV0))throw Error("Unsupported message version");
 const keys=tx.message.staticAccountKeys;
 if(n<1||n>12||keys.length<n||keys[0].toBase58()!==owner||
 tx.signatures.length!==n)throw Error("Unexpected Jupiter fee payer or signer list");
 if(requireOwnerSignature){
  if(allZero(tx.signatures[0])||!nacl.sign.detached.verify(msg,tx.signatures[0],keys[0].toBytes()))
   throw Error("Connected wallet did not sign the exact Jupiter order");
 }else if(!allZero(tx.signatures[0])){
  throw Error("Order already has owner signature before user approval");
 }
 for(let i=1;i<n;i++){
  if(requireOwnerSignature&&allZero(tx.signatures[i]))
   throw Error("Jupiter transaction is missing a required cosigner signature");
  if(!allZero(tx.signatures[i])&&!nacl.sign.detached.verify(msg,tx.signatures[i],keys[i].toBytes()))
   throw Error("Unverifiable Jupiter cosigner signature");
 }
 const others=Buffer.concat(tx.signatures.slice(1).map(s=>Buffer.from(s)));
 return {messageHash:hashBytes(msg),otherSignaturesHash:createHash("sha256").update(others).digest("hex"),
 signature:requireOwnerSignature?bs58.encode(tx.signatures[0]):null};
}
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
async function observeReceipt(userId:string,requestId:string):Promise<Receipt>{
 const sql=await getSql();
 const rows=await sql.query<{
 owner:string;signature:string;status:Receipt["status"];slot:number|string|null;
 provider_state:string;router:string;input_mint:string;output_mint:string;
 input_raw:string;quoted_output_raw:string;provider_output_raw:string|null;
 }>("SELECT owner,signature,status,slot,provider_state,router,input_mint,output_mint,input_raw,quoted_output_raw,provider_output_raw FROM liquify_execution WHERE request_id=$1 AND user_id=$2",
 [requestId,userId]);
 const entry=rows[0];
 if(!entry)throw Error("No receipt for this account and order");
 let status=entry.status,slot=entry.slot==null?null:Number(entry.slot);
 if(status!=="finalized"&&status!=="failed"){
  try{
   const result=await rpc("getSignatureStatuses",[[entry.signature],{searchTransactionHistory:true}]) as {value?:Array<{err:unknown;confirmationStatus?:string|null;slot:number}|null>};
   if(Array.isArray(result?.value)&&result.value.length===1){
    const next=chainOutcome(result.value[0]);
    if(next.status!=="pending"&&(next.status==="failed"||next.status==="finalized"||status==="pending")){
      status=next.status;slot=next.slot;
      await sql.query("UPDATE liquify_execution SET status=$1,slot=$2,checked_at=now() WHERE request_id=$3 AND user_id=$4 AND status NOT IN ('finalized','failed')",
      [status,slot,requestId,userId]);
    }
   }
  }catch{/* Transport failure is not proof of chain failure or success. */}
 }
 return {status,signature:entry.signature,slot,router:entry.router,
 providerState:entry.provider_state,inputMint:entry.input_mint,outputMint:entry.output_mint,
 inputRaw:entry.input_raw,quotedOutputRaw:entry.quoted_output_raw,providerOutputRaw:entry.provider_output_raw,
 network:"mainnet-beta",observedAt:new Date().toISOString(),
 explorer:"https://solscan.io/tx/"+entry.signature,
 warning:status==="pending"?"Submitted or submission uncertain. Do not sign another order until chain status is known.":
 status==="failed"?"The transaction failed on-chain; verify the explorer before retrying.":
 "Solana reports transaction status. Compare actual token balances before treating quoted output as settlement."};
}
export const getLiquifyExecutionAvailability=createServerFn({method:"GET"}).handler(async()=>({
 available:enabled(),network:"mainnet-beta" as const,
 note:enabled()?"Requires a connected wallet, review and signature; no autonomous trades.":"Execution gated; Liquify route research is still available."
}));

export const prepareLiquifyExecution=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((v:unknown)=>intent.parse(v))
 .handler(async({data,context}):Promise<PrepareResponse>=>{
  ensureEnabled();assertIntent(data);
  const u=new URL("https://api.jup.ag/swap/v2/order");
  const q={inputMint:data.inputMint,outputMint:data.outputMint,amount:data.amount,
    taker:data.owner,slippageBps:String(data.slippageBps)};
  u.search=new URLSearchParams(q).toString();
  const res=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(10000),
   headers:{"accept":"application/json","x-api-key":process.env.SENDA_JUPITER_API_KEY!}});
  if(!res.ok)throw Error(res.status===429?"Jupiter is rate limiting new orders":"Jupiter could not prepare this route");
  const responseText=await res.text();
  if(responseText.length>200000)throw Error("Jupiter returned an oversized order");
  let order:ReturnType<typeof assertOrder>;
  try{order=assertOrder(JSON.parse(responseText),data)}
  catch{throw Error("Fresh Jupiter order was unavailable or did not meet user constraints");}
  const tx=decodeTx(order.transaction);
  const proof=inspectSigners(tx,data.owner,false);
  const ticket=makeTicket({userId:context.userId,...data,requestId:order.requestId,
   messageHash:proof.messageHash,otherSignaturesHash:proof.otherSignaturesHash,
   outAmount:order.outAmount,feeBps:order.feeBps,router:order.router},secret());
  const issued=readTicket(ticket,secret(),context.userId);
  return {ticket,transaction:order.transaction,requestId:order.requestId,owner:data.owner,router:order.router,
   inputMint:data.inputMint,outputMint:data.outputMint,inputRaw:data.amount,
   quotedOutputRaw:order.outAmount,feeBps:order.feeBps,expiresAt:issued.expiresAt,
   network:"mainnet-beta",note:"Fresh wallet-bound Jupiter order. Review and sign promptly. Quoted output is not guaranteed."};
 });

export const executeLiquifyExecution=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((v:unknown)=>execution.parse(v))
 .handler(async({data,context}):Promise<Receipt>=>{
  ensureEnabled();
  const bound=readTicket(data.ticket,secret(),context.userId);
  const signed=decodeTx(data.signedTransaction);
  const check=inspectSigners(signed,bound.owner,true);
  if(check.messageHash!==bound.messageHash||check.otherSignaturesHash!==bound.otherSignaturesHash||!check.signature)
   throw Error("Signed Jupiter transaction does not match the authorized order");
  const signature=check.signature;
  const sql=await getSql();
  const claimed=await sql.query<{request_id:string}>(
   "INSERT INTO liquify_execution(request_id,user_id,owner,signature,message_hash,network,input_mint,output_mint,input_raw,quoted_output_raw,router,fee_bps) VALUES($1,$2,$3,$4,$5,'mainnet-beta',$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING request_id",
   [bound.requestId,context.userId,bound.owner,signature,bound.messageHash,bound.inputMint,
    bound.outputMint,bound.amount,bound.outAmount,bound.router,bound.feeBps]);
  if(claimed.length===0){
   const previous=await sql.query<{signature:string}>(
     "SELECT signature FROM liquify_execution WHERE request_id=$1 AND user_id=$2 AND owner=$3",
     [bound.requestId,context.userId,bound.owner]);
   if(previous[0]?.signature!==signature)throw Error("Duplicate transaction signature or conflicting order: no new submission");
   return observeReceipt(context.userId,bound.requestId);
  }
  try{
   const response=await fetch("https://api.jup.ag/swap/v2/execute",{
    method:"POST",redirect:"error",signal:AbortSignal.timeout(30000),
    headers:{"accept":"application/json","content-type":"application/json",
      "x-api-key":process.env.SENDA_JUPITER_API_KEY!},
    body:JSON.stringify({signedTransaction:data.signedTransaction,requestId:bound.requestId})});
   if(response.ok){
    const rawResponse=await response.text();
    if(rawResponse.length<=30000){
     const provider=providerOutcome(JSON.parse(rawResponse));
     const state=provider.signature&&provider.signature!==signature?"signature-mismatch":provider.status;
     await sql.query("UPDATE liquify_execution SET provider_state=$1,provider_input_raw=$2,provider_output_raw=$3,checked_at=now() WHERE request_id=$4 AND user_id=$5",
      [state,provider.totalInput,provider.totalOutput,bound.requestId,context.userId]);
    }
   }
  }catch{/* An uncertain provider response must remain pending, never auto-resubmitted. */}
  return observeReceipt(context.userId,bound.requestId);
 });
export const getLiquifyExecutionReceipt=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((v:unknown)=>receiptInput.parse(v))
 .handler(async({data,context}):Promise<Receipt>=>{
  if(!receiptEnabled())throw Error("Receipt recovery is not configured");
  const bound=readTicket(data.ticket,secret(),context.userId,{lookup:true});
  return observeReceipt(context.userId,bound.requestId);
 });

/**
 * Durable receipt recovery independent of the short-lived executable ticket.
 * Only records previously submitted under the authenticated account are visible.
 * This endpoint NEVER prepares, signs or resubmits transactions.
 */
export const listLiquifyExecutionHistory=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>receiptHistoryInput.parse(input))
 .handler(async({data,context})=>{
  if(!receiptEnabled())return {available:false as const,network:"mainnet-beta" as const,rows:[]};
  const sql=await getSql();
  const rows=await sql.query<{
   request_id:string;owner:string;signature:string;status:Receipt["status"];
   router:string;provider_state:string;input_mint:string;output_mint:string;
   input_raw:string;quoted_output_raw:string;slot:number|string|null;created_at:string|Date;
  }>("SELECT request_id,owner,signature,status,router,provider_state,input_mint,output_mint,input_raw,quoted_output_raw,slot,created_at FROM liquify_execution WHERE user_id=$1 ORDER BY created_at DESC, request_id DESC LIMIT $2",
   [context.userId,data.limit]);
  return {available:true as const,network:"mainnet-beta" as const,
   rows:rows.map(row=>({
    requestId:row.request_id,owner:row.owner,signature:row.signature,status:row.status,
    router:row.router,providerState:row.provider_state,
    inputMint:row.input_mint,outputMint:row.output_mint,
    inputRaw:row.input_raw,quotedOutputRaw:row.quoted_output_raw,
    slot:row.slot==null?null:Number(row.slot),createdAt:new Date(row.created_at).toISOString(),
    explorer:"https://solscan.io/tx/"+row.signature
   }))};
 });
/** Recheck an already account-scoped submitted request after tab reload or ticket expiry. */
export const refreshLiquifyExecutionReceiptById=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>receiptByIdInput.parse(input))
 .handler(async({data,context}):Promise<Receipt>=>{
  if(!receiptEnabled())throw Error("Receipt recovery is not configured");
  return observeReceipt(context.userId,data.requestId);
 });
