import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const sqlFile=name=>readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8");
async function boot(){
 const db=new PGlite();
 await db.waitReady;
 for(const migration of ["0020_agent_trade_governance.sql","0021_agent_trusted_evidence.sql","0022_agent_research_receipts.sql"])
  await db.exec(sqlFile(migration));
 return db;
}
const mint="So11111111111111111111111111111111111111112";
async function add(db,user="user1",agent="agent1"){
 return db.query(`insert into agent_trade_governance
 (user_id,agent_id,name,mode,allowed_venue,allowed_mint,max_order_usd,max_daily_turnover_usd)
 values ($1,$2,'Research','propose','jupiter',$3,25,100)`,[user,agent,mint]);
}
test("policies remain scoped by composite user/agent key and hard-disabled execution",async()=>{
 const db=await boot();
 try{
  await add(db,"user1","sameagent");await add(db,"user2","sameagent");
  const r=await db.query("select user_id from agent_trade_governance where user_id=$1",["user1"]);
  assert.equal(r.rows.length,1);assert.equal(r.rows[0].user_id,"user1");
  await assert.rejects(()=>db.query("update agent_trade_governance set live_execution_enabled=true"));
  await assert.rejects(()=>db.query("update agent_trade_governance set mode='execute'"));
  await assert.rejects(()=>db.query("update agent_trade_governance set max_order_usd=2000"));
 }finally{await db.close();}
});
test("optimistic revision updates reject stale revisions",async()=>{
 const db=await boot();
 try{
  await add(db);
  const a=await db.query("update agent_trade_governance set revision=revision+1 where user_id=$1 and agent_id=$2 and revision=1 returning revision",["user1","agent1"]);
  assert.equal(a.rows[0].revision,2);
  const b=await db.query("update agent_trade_governance set revision=revision+1 where user_id=$1 and agent_id=$2 and revision=1 returning revision",["user1","agent1"]);
  assert.equal(b.rows.length,0);
 }finally{await db.close();}
});
test("pretrade decisions cannot claim execution or duplicate a request ID",async()=>{
 const db=await boot();
 try{
  await add(db);
  const args=["user1","req1","agent1","quote1","buy","jupiter",mint,10,"DENY","NOT_CONFIGURED",1,"a".repeat(64)];
  const insert=`insert into agent_trade_decision
   (user_id,request_id,agent_id,quote_id,side,venue,mint,notional_usd,decision,reason_code,policy_revision,evidence_sha256)
   values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`;
  await db.query(insert,args);
  await assert.rejects(()=>db.query(insert,args));
  await assert.rejects(()=>db.query("update agent_trade_decision set confirmed_execution=true"));
  const r=await db.query("select count(*)::int as count from agent_trade_decision where user_id='user1'");
  assert.equal(r.rows[0].count,1);
 }finally{await db.close();}
});
test("research receipt and evidence tables enforce parent agent",async()=>{
 const db=await boot();
 try{
  await add(db);
  await db.query(`insert into agent_trade_research_receipt(user_id,request_id,agent_id,quote_id,status,response)
   values($1,$2,$3,$4,$5,$6::jsonb)`,["user1","run1","agent1","q1","HOLD",JSON.stringify({reason:"NO_ACCOUNT_PROOF"})]);
  await assert.rejects(()=>db.query(`insert into agent_trade_research_receipt(user_id,request_id,agent_id,quote_id,status,response)
   values('user1','run2','other','q2','REVIEW','{}'::jsonb)`));
  await assert.rejects(()=>db.query(`insert into agent_trade_market_evidence
   (user_id,agent_id,quote_id,venue,mint,source_id,source_receipt_sha256,
    quote_observed_at,oracle_observed_at,spread_bps,liquidity_usd,oracle_healthy,market_halted)
   values('user1','other','q1','jupiter',$1,'src',$2,now(),now(),4,100000,true,false)`,[mint,"a".repeat(64)]));
 }finally{await db.close();}
});
