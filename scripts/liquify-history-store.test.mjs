import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {PGlite} from "@electric-sql/pglite";
import {findReceiptForSubject,listReceiptHistory,readReceiptHistoryEvidence,receiptHistoryEnabled,HISTORY_LIMIT} from "../src/lib/liquify-history-store.mjs";

const genesis="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2d";
const sig="3".repeat(86)+"Ab";
const entry={request_id:"request-a-01",signature:sig,status:"pending",slot:null};

test("history is explicitly enabled on a private DB with session authentication, independent of execution",()=>{
 const baseline={DATABASE_URL:"unused test fixture",SENDA_LIQUIFY_EXECUTION_ENABLED:"false"};
 assert.equal(receiptHistoryEnabled(baseline),false);
 const enabled={...baseline,SENDA_LIQUIFY_RECEIPT_HISTORY_ENABLED:"true"};
 assert.equal(receiptHistoryEnabled(enabled),true);
 assert.equal(receiptHistoryEnabled({...enabled,DATABASE_URL:" "}),false);
 assert.equal(receiptHistoryEnabled({...enabled,VITE_AUTH_ENABLED:"false"}),false);
});

test("real isolated PostgreSQL semantics: fixed bound, stable ordering, hidden metadata, no cross-account receipt",async(t)=>{
 const db=await PGlite.create();t.after(()=>db.close());
 for(const name of ["0012_liquify_execution.sql","0023_liquify_settlement.sql"])
  await db.exec(await readFile(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const query=async (text,params)=>(await db.query(text,params)).rows;
 const vals=Array.from("123456789ABCDEFGH");
 for(const [i,base] of vals.entries())await query(
  "INSERT INTO liquify_execution(request_id,user_id,owner,signature,message_hash,network,input_mint,output_mint,input_raw,quoted_output_raw,router,fee_bps,created_at,minimum_output_raw) VALUES($1,$2,$3,$4,$5,'mainnet-beta','fake-input','fake-output','7','8','metis',0,'2026-12-19T08:00:00Z','6')",
  ["request-"+String(i).padStart(2,"0"),i===16?"tenant-B":"tenant-A","4".repeat(44),base.repeat(86)+"Ab","a".repeat(64)]);
 const a=await listReceiptHistory(query,"tenant-A"),b=await listReceiptHistory(query,"tenant-B");
 assert.equal(a.length,HISTORY_LIMIT);
 assert.deepEqual(a.map(x=>x.requestId),Array.from({length:12},(_,i)=>"request-"+String(15-i).padStart(2,"0")));
 assert.deepEqual(Object.keys(a[0]).sort(),["createdAt","recordedStatus","requestId","signature"]);
 assert.equal(b.length,1);assert.equal(b[0].requestId,"request-16");
 assert.equal((await findReceiptForSubject(query,"tenant-B","request-16")).signature,b[0].signature);
 await assert.rejects(findReceiptForSubject(query,"tenant-A","request-16"),/No receipt/);
 await assert.rejects(findReceiptForSubject(query,"tenant-B","request-01"),/No receipt/);
 let reads=0;
 const deny=async()=>{reads++;return []};
 await assert.rejects(listReceiptHistory(deny,"dev-user"),/verified account/);
 await assert.rejects(listReceiptHistory(deny,""),/verified account/);
 await assert.rejects(findReceiptForSubject(deny,"tenant-A","request-01?rpc=bad"),/Invalid receipt/);
 assert.equal(reads,0);
 assert.equal(Number((await query("SELECT COUNT(*) AS count FROM liquify_execution",[]))[0].count),17);
});
test("recheck reads only the exact signature on the pinned mainnet and ignores pre-finality errors",async()=>{
 const calls=[];
 const rpc=async (method,params)=>{
  calls.push([method,params]);
  return method==="getGenesisHash"?genesis:{value:[{err:"not rooted",confirmationStatus:"confirmed",slot:42}]};
 };
 assert.deepEqual(await readReceiptHistoryEvidence(rpc,entry),{value:[null]});
 assert.deepEqual(calls,[["getGenesisHash",[]],["getSignatureStatuses",[[sig],{searchTransactionHistory:true}]]]);
 const wrongCalls=[];
 await assert.rejects(readReceiptHistoryEvidence(async m=>{wrongCalls.push(m);return "wrong cluster";},entry),/Mainnet RPC/);
 assert.deepEqual(wrongCalls,["getGenesisHash"]);
});
test("old terminal rows require independent corroboration at identical finalized slot",async()=>{
 const wrong=[
  {confirmationStatus:"processed",slot:42,err:"not rooted"},
  {confirmationStatus:"finalized",slot:43,err:"other slot"},
  {confirmationStatus:"finalized",slot:42,err:null},
  null
 ];
 const original={...entry,status:"failed",slot:42};
 const fake=value=>async m=>m==="getGenesisHash"?genesis:{value:[value]};
 for(const v of wrong)await assert.rejects(readReceiptHistoryEvidence(fake(v),original),/not corroborated/);
 const failure={confirmationStatus:"finalized",slot:42,err:"rooted failure"};
 assert.deepEqual(await readReceiptHistoryEvidence(fake(failure),original),{value:[failure]});
 const success={confirmationStatus:"finalized",slot:42,err:null};
 assert.deepEqual(await readReceiptHistoryEvidence(fake(success),{...original,status:"finalized"}),{value:[success]});
});
