import {randomBytes} from 'node:crypto';
import {decode58,USDC,paymentVerify,validateWallet} from './fintech.mjs';
import {buildUsdcPayLink} from '../../src/lib/solana-pay-request.mjs';
import {verifySolanaPayReference} from './solana-pay-proof.mjs';
const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const encode=b=>{let n=BigInt('0x'+b.toString('hex')),s='';while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const v of b){if(v!==0)break;s='1'+s;}return s;};
const id=/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/;
export class MerchantError extends Error{constructor(status,code){super(code);this.status=status;this.code=code;}}
const invalid=()=>{throw new MerchantError(400,'INVALID_INVOICE_INPUT');};
function check(x,keys){if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k))||typeof x.invoiceId!=='string'||!id.test(x.invoiceId))invalid();}
function present(row){
 if(!row)throw new MerchantError(404,'INVOICE_NOT_FOUND');
 return {...row,network:'solana-mainnet',asset:'USDC',status:row.signature?'reconciled':'awaiting-payment',
  uri:row.signature?null:buildUsdcPayLink({to:row.recipient,cents:row.cents,mint:USDC,reference:row.reference}),
  custody:false,financialExecution:false};
}
export async function merchant(action,args,{env={},query,principal,request=fetch}={}){
 const op=action.slice('payments.invoice.'.length),scope={create:'invoices:write',get:'invoices:read',reconcile:'invoices:reconcile'}[op];
 if(!scope||principal?.scope!==scope||typeof principal.keyHash!=='string'||!/^[a-f0-9]{64}$/.test(principal.keyHash))throw new MerchantError(403,'SCOPE_DENIED');
 if(env.SENDA_MERCHANT_ENABLED!=='true'||typeof query!=='function')throw new MerchantError(503,'MERCHANT_UNAVAILABLE');
 check(args,op==='create'?['invoiceId','recipient','cents']:op==='reconcile'?['invoiceId','signature']:['invoiceId']);
 async function db(operation,terms={},sig=null,slot=null){
  try{
   const rows=await query('SELECT public.senda_merchant_invoice($1,$2,$3,$4,$5,$6,$7,$8) AS invoice',
    [principal.keyHash,operation,args.invoiceId,terms.recipient??null,terms.cents??null,terms.reference??null,sig,slot]);
   if(rows.length!==1)throw Error('Invalid invoice response');return rows[0].invoice;
  }catch(e){
   if(e.code==='23505')throw new MerchantError(409,'INVOICE_CONFLICT');
   if(e.code==='42501')throw new MerchantError(403,'INVOICE_ACCESS_DENIED');
   throw new MerchantError(503,'INVOICE_STORE_UNAVAILABLE');
  }
 }
 if(op==='create'){
  try{validateWallet({address:args.recipient});if(!Number.isSafeInteger(args.cents)||args.cents<1||args.cents>1000000)invalid();}catch{invalid();}
  return present(await db('create',{...args,reference:encode(randomBytes(32))}));
 }
 if(op==='get')return present(await db('get'));
 try{decode58(args.signature,64);}catch{invalid();}
 // Read the terms under the reconcile scope without granting invoices:read.
 const row=await db('reconcile-read');
 if(!row)throw new MerchantError(404,'INVOICE_NOT_FOUND');
 if(row.signature){
  if(row.signature!==args.signature)throw new MerchantError(409,'INVOICE_CONFLICT');
  return present(row);
 }
 let evidence;try{evidence=await paymentVerify({signature:args.signature,recipient:row.recipient,reference:row.reference,cents:row.cents},{env,request});}
 catch{throw new MerchantError(503,'CHAIN_EVIDENCE_UNAVAILABLE');}
 if(evidence.status!=='finalized-transfer-matched')return {...present(row),verification:evidence.status};
 // Optional second independent RPC proof. This does not sign or credit money.
 // Only the immutable tenant-scoped invoice row supplies terms; caller cannot override.
 if(env.SENDA_MERCHANT_PROOF_V2_ENABLED==='true'){
  if(env.SENDA_PAYMENT_PROOF_ENABLED!=='true'||!env.SENDA_FINTECH_SOLANA_RPC)
   throw new MerchantError(503,'CHAIN_REFERENCE_PROOF_NOT_CONFIGURED');
  const proof=await verifySolanaPayReference({
   signature:args.signature,recipient:row.recipient,reference:row.reference,cents:row.cents
  },{endpoint:env.SENDA_FINTECH_SOLANA_RPC,fetchImpl:request});
  if(!proof.verified||proof.signature!==evidence.signature||proof.slot!==evidence.slot)
   return {...present(row),verification:proof.code||'CHAIN_REFERENCE_PROOF_UNAVAILABLE'};
 }
 return present(await db('reconcile',row,evidence.signature,String(evidence.slot)));
}
