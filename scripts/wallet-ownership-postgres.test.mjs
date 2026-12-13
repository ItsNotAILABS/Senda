import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {randomUUID,generateKeyPairSync,sign} from "node:crypto";
import pg from "pg";
import {issueWalletLink,confirmWalletLink,readOwnedReceiptPage,
 listOwnedWallets} from "../src/lib/wallet-ownership.mjs";
const connectionString=process.env.SENDA_WALLET_TEST_DATABASE_URL;
const run=connectionString?test:test.skip;
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes){
 let n=BigInt("0x"+Buffer.from(bytes).toString("hex")),value="";
 while(n>0n){value=ALPHABET[Number(n%58n)]+value;n/=58n;}
 let i=0;while(i<bytes.length&&bytes[i]===0)i++;
 return "1".repeat(i)+value;
}
run("real PostgreSQL: single-use ownership, concurrent quotas and tenant-isolated receipts",async()=>{
 const pool=new pg.Pool({connectionString,max:8,connectionTimeoutMillis:4500});
 const sql=async(statement,params=[])=>(await pool.query(statement,params)).rows;
 const {privateKey,publicKey}=generateKeyPairSync("ed25519");
 const wallet=base58(publicKey.export({format:"der",type:"spki"}).subarray(-32));
 const owner="owner-"+randomUUID(),other="other-"+randomUUID();
 const signature=msg=>sign(null,Buffer.from(msg,"utf8"),privateKey).toString("hex");
 try{
  // Only a throwaway database with explicit tests may be used.
  const hostname=new URL(connectionString).hostname;
  if(!["127.0.0.1","localhost"].includes(hostname))
   throw Error("REFUSING_NON_LOCAL_TEST_DATABASE");
  for(const migration of ["0001_auth.sql","0011_wallet_chain_receipt.sql","0023_wallet_owned_receipts.sql"]){
   const sqlText=readFileSync(new URL("../migrations/"+migration,import.meta.url),"utf8");
   await pool.query(sqlText);
  }
  for(const user of [owner,other]){
   await sql('INSERT INTO "user"("id","name","email","emailVerified") VALUES ($1,$2,$3,false)',
    [user,"Test user",user+"@example.test"]);
  }
  const proof=await issueWalletLink({query:sql,userId:owner,wallet});
  const results=await Promise.allSettled(Array.from({length:12},()=>confirmWalletLink({
   query:sql,userId:owner,challengeId:proof.challengeId,
   signatureHex:signature(proof.message)
  })));
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1,"One-time proof must not be reusable");
  const linked=await listOwnedWallets({query:sql,userId:owner});
  assert.equal(linked.length,1);assert.equal(linked[0].wallet_address,wallet);
  const competing=await issueWalletLink({query:sql,userId:other,wallet});
  await assert.rejects(confirmWalletLink({query:sql,userId:other,
   challengeId:competing.challengeId,signatureHex:signature(competing.message)}),
   /WALLET_OWNERSHIP_CONFLICT/);
  await assert.rejects(readOwnedReceiptPage({query:sql,userId:other,wallet}),/OWNERSHIP_REQUIRED/);
  for(let i=0;i<3;i++)await sql(
   "INSERT INTO wallet_chain_receipt(network,owner,signature,status,slot) VALUES('mainnet-beta',$1,$2,'finalized',$3)",
   [wallet,String(i+2).repeat(85),100+i]
  );
  const first=await readOwnedReceiptPage({query:sql,userId:owner,wallet,limit:2});
  assert.equal(first.rows.length,2);assert.equal(first.hasMore,true);
  assert.equal(first.spendingAuthorized,false);
  const second=await readOwnedReceiptPage({query:sql,userId:owner,wallet,limit:2,cursor:first.nextCursor});
  assert.equal(second.rows.length,1);assert.equal(second.hasMore,false);
  assert.notEqual(second.rows[0].signature,first.rows[0].signature);
  const issuance=await Promise.allSettled(Array.from({length:6},()=>issueWalletLink({query:sql,userId:other,wallet})));
  // One other-user challenge already issued above, so only four more can be created.
  assert.equal(issuance.filter(x=>x.status==="fulfilled").length,4);
  assert.equal(issuance.filter(x=>x.status==="rejected").length,2);
 }finally{
  // Tests run ONLY in disposable localhost CI DB; cleanup in reverse FK order.
  await pool.query("DELETE FROM senda_wallet_owner_link WHERE user_id=ANY($1::text[])",[[owner,other]]);
  await pool.query("DELETE FROM senda_wallet_link_challenge WHERE user_id=ANY($1::text[])",[[owner,other]]);
  await pool.query("DELETE FROM senda_wallet_link_quota WHERE user_id=ANY($1::text[])",[[owner,other]]);
  await pool.query("DELETE FROM wallet_chain_receipt WHERE owner=$1",[wallet]);
  await pool.query('DELETE FROM "user" WHERE "id"=ANY($1::text[])',[[owner,other]]);
  await pool.end();
 }
});
