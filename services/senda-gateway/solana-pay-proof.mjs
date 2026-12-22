/**
 * Verified Solana Pay reference evidence from finalized Solana mainnet RPC.
 * Read-only. Does not credit a merchant, reserve a reference, execute a transfer,
 * verify a bank deposit, or settle an invoice. A tenant must bind a reference to
 * an immutable commercial invoice separately before granting goods/services.
 */
import {centsToUsdcRaw} from "../../src/lib/usdc-amount.mjs";
import {isV2TransactionId,rpcTransactionMatchesId} from "../../src/lib/post-quantum/tx-id.mjs";

const USDC="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const TOKEN="TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const MAINNET_GENESIS="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const RAW=/^(0|[1-9][0-9]*)$/;
const U64=(1n<<64n)-1n;
const reason=(code,extra={})=>Object.freeze({
 schema:"senda.pay.chain-proof.v1",network:"mainnet-beta",asset:"USDC",
 state:code==="CHAIN_PAYMENT_VERIFIED"?"verified":code==="REFERENCE_NOT_FOUND"?"not-found":
  code==="PENDING_FINALITY"?"pending":"unavailable",
 code,verified:code==="CHAIN_PAYMENT_VERIFIED",merchantCredited:false,
 invoiceSettled:false,financialExecution:false,...extra
});
function b58(value,length){
 if(typeof value!=="string"||value.length<1||value.length>100)throw Error("INVALID_BASE58");
 let n=0n;
 for(const char of value){
  const i=ALPHABET.indexOf(char);
  if(i<0)throw Error("INVALID_BASE58");
  n=n*58n+BigInt(i);
 }
 const bytes=[];
 while(n>0n){bytes.unshift(Number(n&255n));n>>=8n;}
 for(let i=0;i<value.length&&value[i]==="1";i++)bytes.unshift(0);
 if(bytes.length!==length)throw Error("INVALID_BASE58_LENGTH");
 return Buffer.from(bytes);
}
function key(value){b58(value,32);return value;}
function sig(value){if(isV2TransactionId(value))return value;b58(value,64);return value;}
function raw(value){return typeof value==="string"&&RAW.test(value)&&BigInt(value)<=U64;}
function accountKey(value){return typeof value==="string"?value:value?.pubkey;}
function flattenKeys(message,meta){
 if(!Array.isArray(message?.accountKeys)||!message.accountKeys.length)return null;
 const staticKeys=message.accountKeys.map(accountKey);
 const loaded=[...(meta?.loadedAddresses?.writable??[]),...(meta?.loadedAddresses?.readonly??[])];
 if(!staticKeys.every(x=>typeof x==="string")||!loaded.every(x=>typeof x==="string"))return null;
 const all=[...staticKeys,...loaded];
 if(all.length>256||new Set(all).size!==all.length)return null;
 try{all.forEach(key);}catch{return null;}
 return all;
}
function readonlyReference(message,meta,index){
 const h=message?.header,staticLen=message?.accountKeys?.length??0;
 if(!h||![h.numRequiredSignatures,h.numReadonlySignedAccounts,h.numReadonlyUnsignedAccounts].every(Number.isSafeInteger)||
   h.numRequiredSignatures<1||h.numRequiredSignatures>staticLen||
   h.numReadonlySignedAccounts<0||h.numReadonlySignedAccounts>h.numRequiredSignatures||
   h.numReadonlyUnsignedAccounts<0||h.numReadonlyUnsignedAccounts>staticLen-h.numRequiredSignatures)return false;
 if(index<staticLen){
  if(index<h.numRequiredSignatures)return false;
  return index>=staticLen-h.numReadonlyUnsignedAccounts;
 }
 const writable=meta?.loadedAddresses?.writable?.length??0;
 return index>=staticLen+writable;
}
function amountOf(index,meta,keys,mint,owner){
 if(!Array.isArray(meta?.preTokenBalances)||!Array.isArray(meta?.postTokenBalances))return null;
 const rows=[];
 for(const [side,data] of [["pre",meta.preTokenBalances],["post",meta.postTokenBalances]]){
  const seen=new Set();
  for(const x of data){
   if(!x||!Number.isSafeInteger(x.accountIndex)||x.accountIndex<0||x.accountIndex>=keys.length)return null;
   if(x.accountIndex!==index)continue;
   if(seen.has(x.accountIndex)||x.mint!==mint||x.owner!==owner||
      x.programId&&x.programId!==TOKEN||x.uiTokenAmount?.decimals!==6||
      !raw(x.uiTokenAmount?.amount))return null;
   seen.add(x.accountIndex);
   rows.push({side,amount:BigInt(x.uiTokenAmount.amount)});
  }
 }
 if(!rows.length)return null;
 return (rows.find(x=>x.side==="post")?.amount??0n)-(rows.find(x=>x.side==="pre")?.amount??0n);
}
function netRecipientDelta(meta,keys,recipient){
 if(!Array.isArray(meta?.preTokenBalances)||!Array.isArray(meta?.postTokenBalances))return null;
 let pre=0n,post=0n,found=false;
 for(const [side,rows] of [["pre",meta.preTokenBalances],["post",meta.postTokenBalances]]){
  const unique=new Set();
  for(const x of rows){
   if(!x||!Number.isSafeInteger(x.accountIndex)||x.accountIndex<0||x.accountIndex>=keys.length)return null;
   if(x.owner!==recipient||x.mint!==USDC)continue;
   if(unique.has(x.accountIndex)||x.programId&&x.programId!==TOKEN||
     x.uiTokenAmount?.decimals!==6||!raw(x.uiTokenAmount?.amount))return null;
   unique.add(x.accountIndex);found=true;
   if(side==="pre")pre+=BigInt(x.uiTokenAmount.amount);
   else post+=BigInt(x.uiTokenAmount.amount);
  }
 }
 return found?post-pre:null;
}
function decode58(value){
 if(typeof value!=="string"||value.length>100)return null;
 let n=0n;
 for(const ch of value){const i=ALPHABET.indexOf(ch);if(i<0)return null;n=n*58n+BigInt(i);}
 const out=[];
 while(n>0n){out.unshift(Number(n&255n));n>>=8n;}
 for(let i=0;i<value.length&&value[i]==="1";i++)out.unshift(0);
 return Buffer.from(out);
}
function transferAmount(data){
 const bytes=decode58(data);
 if(!bytes)return null;
 if(bytes.length===9&&bytes[0]===3)return {kind:"transfer",raw:bytes.readBigUInt64LE(1)};
 if(bytes.length===10&&bytes[0]===12&&bytes[9]===6)
  return {kind:"transferChecked",raw:bytes.readBigUInt64LE(1)};
 return null;
}
/**
 * Evidence is an unmodified RPC getTransaction response (encoding "json").
 * Reference must be on the SAME classic SPL transfer instruction. A memo or
 * unrelated mention is not sufficient. Native SOL and Token-2022 excluded.
 */
export function verifyRawUsdcReferenceTransaction(tx,{reference,recipient,cents,signature,slot}={}){
 const unavailable=code=>reason(code);
 try{key(reference);key(recipient);sig(signature);}
 catch{return unavailable("INVALID_PROOF_ARGUMENTS");}
 let amount;
 try{amount=centsToUsdcRaw(cents);}catch{return unavailable("INVALID_PAYMENT_AMOUNT");}
 if(!tx||!Number.isSafeInteger(slot)||slot<1||tx.slot!==slot||tx.meta?.err!==null||
   !rpcTransactionMatchesId(tx,signature))
  return unavailable("TRANSACTION_IDENTITY_OR_FINALITY_MISMATCH");
 const message=tx.transaction?.message,keys=flattenKeys(message,tx.meta);
 if(!keys||!Array.isArray(message?.instructions))return unavailable("TRANSACTION_SCHEMA_UNAVAILABLE");
 const refIndex=keys.indexOf(reference);
 if(refIndex<0||keys.lastIndexOf(reference)!==refIndex||!readonlyReference(message,tx.meta,refIndex))
  return unavailable("REFERENCE_MISSING_OR_NOT_READONLY");
 let matching=0;
 for(const ix of message.instructions){
  if(!Number.isSafeInteger(ix?.programIdIndex)||keys[ix.programIdIndex]!==TOKEN||!Array.isArray(ix.accounts))continue;
  const transfer=transferAmount(ix.data);
  if(!transfer)continue;
  const checked=transfer.kind==="transferChecked",minimum=checked?4:3;
  if(ix.accounts.length<minimum+1||!ix.accounts.includes(refIndex)||
    ix.accounts.indexOf(refIndex)<minimum||transfer.raw!==amount)continue;
  if(ix.accounts.some(i=>!Number.isSafeInteger(i)||i<0||i>=keys.length)||
    new Set(ix.accounts).size!==ix.accounts.length)return unavailable("MALFORMED_TRANSFER_ACCOUNTS");
  // This path only certifies a wallet-signed single-authority transfer. Multisig
  // token authority needs a different proof contract, not inferred signers.
  const authIndex=ix.accounts[checked?3:2];
  if(authIndex>=message.header.numRequiredSignatures||
    tx.transaction.signatures.length!==message.header.numRequiredSignatures)continue;
  const destIndex=ix.accounts[checked?2:1];
  if(checked&&keys[ix.accounts[1]]!==USDC)continue;
  const credited=amountOf(destIndex,tx.meta,keys,USDC,recipient);
  if(credited===null||credited!==amount)continue;
  matching++;
 }
 if(matching!==1)return unavailable(matching>1?"AMBIGUOUS_MULTIPLE_TRANSFERS":"REFERENCE_NOT_BOUND_TO_PAYMENT");
 const net=netRecipientDelta(tx.meta,keys,recipient);
 if(net!==amount)return unavailable("RECIPIENT_NET_BALANCE_MISMATCH");
 return reason("CHAIN_PAYMENT_VERIFIED",{signature,slot,reference,recipient,mint:USDC,
  receivedRaw:amount.toString(),evidenceSource:"solana-finalized-raw-transaction-and-token-balances"});
}
function rpcFactory({endpoint,fetchImpl,timeoutMs}){
 let url;try{url=new URL(endpoint);}catch{throw Error("INVALID_SOLANA_RPC_CONFIG");}
 if(url.protocol!=="https:"||url.username||url.password||typeof fetchImpl!=="function"||
    !Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>20000)
  throw Error("INVALID_SOLANA_RPC_CONFIG");
 return async(method,params)=>{
  let resp,data;
  try{
   resp=await fetchImpl(url.toString(),{method:"POST",
    headers:{"content-type":"application/json",accept:"application/json"},
    body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),redirect:"error",cache:"no-store",
    signal:AbortSignal.timeout(timeoutMs)});
   if(!resp.ok)throw Error("RPC_HTTP_FAILURE");
   data=await resp.json();
  }catch{throw Error("SOLANA_RPC_UNAVAILABLE");}
  if(!data||data.jsonrpc!=="2.0"||data.id!==1||data.error||!Object.hasOwn(data,"result"))
   throw Error("SOLANA_RPC_INVALID_RESPONSE");
  return data.result;
 };
}
/** Bounded read-only mainnet proof; no caller-selected RPC, funds or custody. */
export async function verifySolanaPayReference({reference,recipient,cents,signature}={},
 {endpoint="https://api.mainnet-beta.solana.com",fetchImpl=globalThis.fetch,timeoutMs=8000,maxSearch=8}={}){
 try{key(reference);key(recipient);if(signature!==undefined)sig(signature);centsToUsdcRaw(cents);}
 catch{return reason("INVALID_PAYMENT_PROOF_REQUEST");}
 if(!Number.isInteger(maxSearch)||maxSearch<1||maxSearch>12)throw Error("INVALID_SEARCH_LIMIT");
 const rpc=rpcFactory({endpoint,fetchImpl,timeoutMs});
 let genesis;
 try{genesis=await rpc("getGenesisHash",[]);}
 catch{return reason("SOLANA_RPC_UNAVAILABLE");}
 if(genesis!==MAINNET_GENESIS)return reason("WRONG_SOLANA_CLUSTER");
 let candidates;
 try{candidates=await rpc("getSignaturesForAddress",[reference,{limit:maxSearch,commitment:"finalized"}]);}
 catch{return reason("SOLANA_RPC_UNAVAILABLE");}
 if(!Array.isArray(candidates)||candidates.length>maxSearch)return reason("INVALID_REFERENCE_HISTORY");
 const seen=new Set(),all=[];
 for(const row of candidates){
  try{sig(row.signature);}catch{return reason("INVALID_REFERENCE_HISTORY");}
  if(seen.has(row.signature)||!Number.isSafeInteger(row.slot)||row.slot<1||
    !Object.hasOwn(row,"err"))return reason("INVALID_REFERENCE_HISTORY");
  seen.add(row.signature);
  if(signature===undefined||signature===row.signature)all.push(row);
 }
 if(!all.length)return reason("REFERENCE_NOT_FOUND");
 let state;
 try{state=await rpc("getSignatureStatuses",[all.map(x=>x.signature),{searchTransactionHistory:true}]);}
 catch{return reason("SOLANA_RPC_UNAVAILABLE");}
 if(!Array.isArray(state?.value)||state.value.length!==all.length)
  return reason("SOLANA_RPC_INVALID_RESPONSE");
 let pending=false,failed=false;
 for(let i=0;i<all.length;i++){
  const row=all[i],status=state.value[i];
  if(!status){pending=true;continue;}
  if(!Object.hasOwn(status,"err"))return reason("SOLANA_RPC_INVALID_RESPONSE");
  if((row.err===null)!==(status.err===null))return reason("CONFLICTING_RPC_STATUS");
  if(status.err!==null){failed=true;continue;}
  if(status.confirmationStatus!=="finalized"){pending=true;continue;}
  if(status.slot!==row.slot)return reason("CONFLICTING_RPC_SLOTS");
  let tx;
  try{tx=await rpc("getTransaction",[row.signature,{
   encoding:"json",commitment:"finalized",maxSupportedTransactionVersion: 2}]);}
  catch{return reason("SOLANA_RPC_UNAVAILABLE");}
  if(!tx){pending=true;continue;}
  const proof=verifyRawUsdcReferenceTransaction(tx,{
   reference,recipient,cents,signature:row.signature,slot:row.slot});
  if(proof.verified)return proof;
 }
 return reason(pending?"PENDING_FINALITY":failed?"CHAIN_TRANSACTION_FAILED":"REFERENCE_NOT_BOUND_TO_PAYMENT");
}
