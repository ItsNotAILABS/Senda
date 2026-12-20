/**
 * Isolated real PostgreSQL tests for Liquify execution receipts.
 * Opt in with:
 * SENDA_LIQUIFY_TEST_DB_AUTHORIZED=yes
 * SENDA_LIQUIFY_TEST_DATABASE_URL=postgres://.../senda_liquify_test
 * node --test scripts/liquify-execution.pg.test.mjs
 * Never use a production database.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {readFile} from "node:fs/promises";

const databaseUrl=process.env.SENDA_LIQUIFY_TEST_DATABASE_URL;
const authorized=process.env.SENDA_LIQUIFY_TEST_DB_AUTHORIZED==="yes";
const enabled=Boolean(databaseUrl&&authorized);

test("Liquify real PostgreSQL: concurrency, account isolation, signature uniqueness and durable recovery",{
 skip:enabled?false:"Explicit isolated test database not authorized"
},async()=>{
 const {Pool,Client}=await import("pg");
 const parsed=new URL(databaseUrl);
 const dbName=decodeURIComponent(parsed.pathname.slice(1));
 if(!/(^|[_-])(test|sandbox|ci)([_-]|$)/i.test(dbName))throw Error("Refusing to run against a database without an explicit isolated test/ci/sandbox name");
 const namespace="liq_test_"+randomBytes(6).toString("hex");
 const admin=new Client({connectionString:databaseUrl});
 await admin.connect();
 let pool;
 try{
  await admin.query('CREATE SCHEMA "'+namespace+'"');
  pool=new Pool({connectionString:databaseUrl,max:4,options:"-c search_path="+namespace});
  const migration=await readFile(new URL("../migrations/0012_liquify_execution.sql",import.meta.url),"utf8");
  await pool.query(migration);
  const insert="INSERT INTO liquify_execution(request_id,user_id,owner,signature,message_hash,network,input_mint,output_mint,input_raw,quoted_output_raw,router,fee_bps) VALUES($1,$2,$3,$4,$5,'mainnet-beta',$6,$7,$8,$9,$10,$11) ON CONFLICT DO NOTHING RETURNING request_id";
  const params=["request-a-0001","tenant-A","6".repeat(44),"3".repeat(88),"a".repeat(64),"So11111111111111111111111111111111111111112","EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v","10000000","998000","metis",0];
  const results=await Promise.all([pool.query(insert,params),pool.query(insert,params)]);
  assert.equal(results.reduce((n,row)=>n+(row.rowCount??0),0),1,"exactly one concurrent dispatch claim");
  const crossTenant=await pool.query("SELECT signature FROM liquify_execution WHERE request_id=$1 AND user_id=$2",[params[0],"tenant-B"]);
  assert.equal(crossTenant.rowCount,0,"tenant cannot read another tenant's receipt");
  const duplicate=[...params];duplicate[0]="request-b-0002";
  assert.equal((await pool.query(insert,duplicate)).rowCount,0,"signature cannot be claimed by a second request");
  await pool.query("UPDATE liquify_execution SET status=$1,slot=$2 WHERE user_id=$3 AND request_id=$4 AND status NOT IN ('finalized','failed')",["finalized",98765,"tenant-A",params[0]]);
  await pool.query("UPDATE liquify_execution SET status=$1 WHERE user_id=$2 AND request_id=$3 AND status NOT IN ('finalized','failed')",["pending","tenant-A",params[0]]);
  const history=await pool.query("SELECT signature,status,slot FROM liquify_execution WHERE user_id=$1 ORDER BY created_at DESC LIMIT 12",["tenant-A"]);
  assert.equal(history.rows.length,1);
  assert.equal(history.rows[0].status,"finalized","finality remains monotonic");
  assert.equal(Number(history.rows[0].slot),98765);
  const connection=await pool.connect();
  try{
   const recovered=await connection.query("SELECT signature FROM liquify_execution WHERE user_id=$1 AND request_id=$2",["tenant-A",params[0]]);
   assert.equal(recovered.rows[0].signature,params[3],"new DB connection recovers exact signature");
  }finally{connection.release()}
 }finally{
  if(pool)await pool.end();
  await admin.query('DROP SCHEMA IF EXISTS "'+namespace+'" CASCADE');
  await admin.end();
 }
});
