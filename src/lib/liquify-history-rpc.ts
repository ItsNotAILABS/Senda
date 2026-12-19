/** Account history only. This module does not import executable order actions. */
import {createServerFn} from "@tanstack/react-start";
import {z} from "zod";
import {authMiddleware} from "@/lib/auth/middleware";
import {getSql} from "@/lib/db";
import {findReceiptForSubject,listReceiptHistory,receiptHistoryEnabled} from "@/lib/liquify-history-store.mjs";
import type {Receipt} from "@/lib/liquify-receipt-observer.server";
const receiptHistoryInput=z.object({}).strict();
const receiptByIdInput=z.object({requestId:z.string().regex(/^[A-Za-z0-9_.:-]{8,150}$/)}).strict();

// These two endpoints never prepare, sign, execute or retry a Jupiter order.
async function markHistoryPrivate(){
 const {setResponseHeader}=await import("@tanstack/react-start/server");
 setResponseHeader("Cache-Control","private, no-store");
}
export const listLiquifyExecutionHistory=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>receiptHistoryInput.parse(input))
 .handler(async({context})=>{
  await markHistoryPrivate();
  if(!receiptHistoryEnabled(process.env))return {available:false,rows:[]};
  const sql=await getSql();
  return {available:true,rows:await listReceiptHistory(sql.query,context.userId)};
 });
export const recheckLiquifyExecutionHistory=createServerFn({method:"POST"})
 .middleware([authMiddleware])
 .validator((input:unknown)=>receiptByIdInput.parse(input))
 .handler(async({context,data}):Promise<Receipt>=>{
  await markHistoryPrivate();
  if(!receiptHistoryEnabled(process.env)||!process.env.SENDA_SOLANA_RPC_URL?.trim())
   throw Error("Receipt recheck is unavailable");
  const sql=await getSql();
  await findReceiptForSubject(sql.query,context.userId,data.requestId);
  return (await import("@/lib/liquify-receipt-observer.server")).observeReceipt(context.userId,data.requestId,{historyRecheck:true});
 });
