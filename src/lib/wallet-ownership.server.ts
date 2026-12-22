import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {getSql} from "@/lib/db";
import {authMiddleware} from "@/lib/auth/middleware";
import {issueWalletLink,confirmWalletLink,listOwnedWallets,readOwnedReceiptPage} from "@/lib/wallet-ownership.mjs";

const address=z.string().min(32).max(44).regex(/^[1-9A-HJ-NP-Za-km-z]+$/);
const challengeId=z.string().uuid();
const signature=z.string().regex(/^[0-9a-f]{128}$/);
const cursor=z.object({slot:z.number().int().positive(),signature:z.string().regex(/^(?:[1-9A-HJ-NP-Za-km-z]{80,90}|[0-9a-f]{64})$/)});
function ready(){
 return process.env.SENDA_WALLET_LINK_ENABLED==="true"&&process.env.SENDA_ACTIVITY_INDEX_ENABLED==="true"&&process.env.VITE_AUTH_ENABLED!=="false"&&Boolean(process.env.DATABASE_URL?.trim());
}
function requireReady(){
 if(!ready())throw Error("Wallet-owned receipt sync is not enabled on this server.");
}
function realUser(userId:string){
 if(!userId||userId==="dev-user")throw Error("Authenticated Senda account required.");
 return userId;
}
async function query(){
 const sql=await getSql();
 return (statement:string,params?:unknown[])=>sql.query(statement,params);
}
/**
 * Account session is verified by Better Auth middleware.
 * Client never submits a userId. A Solana signature proves control of wallet,
 * not authority to sign any other payment or grant an agent spending rights.
 */
export const requestWalletOwnership=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>z.object({wallet:address}).strict().parse(value))
 .handler(async({data,context})=>{
  requireReady();
  return issueWalletLink({query:await query(),userId:realUser(context.userId),wallet:data.wallet,
   domain:process.env.SENDA_WALLET_LINK_DOMAIN||"senda.pocketnova.app"});
 });
export const verifyWalletOwnership=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>z.object({challengeId,signatureHex:signature}).strict().parse(value))
 .handler(async({data,context})=>{
  requireReady();
  return confirmWalletLink({query:await query(),userId:realUser(context.userId),
    challengeId:data.challengeId,signatureHex:data.signatureHex});
 });
export const myVerifiedWallets=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>z.object({}).strict().parse(value))
 .handler(async({context})=>{
  if(!ready())return {enabled:false as const,wallets:[]};
  const wallets=await listOwnedWallets({query:await query(),userId:realUser(context.userId)});
  return {enabled:true as const,wallets};
 });
export const myOwnedReceipts=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((value:unknown)=>z.object({wallet:address,limit:z.number().int().min(1).max(50).default(20),
  cursor:cursor.nullable().optional()}).strict().parse(value))
 .handler(async({data,context})=>{
  requireReady();
  if(process.env.SENDA_ACTIVITY_INDEX_ENABLED!=="true")
   throw Error("The chain receipt index is not enabled.");
  return readOwnedReceiptPage({query:await query(),userId:realUser(context.userId),
   wallet:data.wallet,limit:data.limit,cursor:data.cursor??null});
 });
