// Dedicated PostgreSQL integration suite; deliberately excluded from npm test.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import pg from "pg";
import { handleService } from "../services/senda-gateway/handler.mjs";
import { setCommercialPlan } from "../services/senda-gateway/commercial.mjs";
import { hashServiceKey } from "../services/senda-gateway/core.mjs";
import { createServiceCredential, revokeServiceCredential } from "../services/senda-gateway/provision.mjs";

if (process.env.SENDA_GATEWAY_PG_TEST !== "1" || process.env.DATABASE_URL ||
    process.env.PGHOST || process.env.PGDATABASE || process.env.PGSERVICE) {
  throw new Error("Refusing: dedicated loopback integration DB only; unset DATABASE_URL and PG overrides");
}
const config = { host: "127.0.0.1", port: 55432, database: "senda_gateway_integration",
  connectionTimeoutMillis: 3000, statement_timeout: 8000, ssl: false };
const admin = new pg.Pool({ ...config, user: "postgres", password: "integration-only-admin", max: 2 });
const runtime = () => new pg.Pool({ ...config, user: "gateway_it_runtime", password: "integration-only-runtime", max: 12 });
const rows = pool => async (sql, params) => (await pool.query(sql, params)).rows;
const aq = rows(admin);
const env = Object.freeze({ SENDA_SERVICES_ENABLED: "true",
  SENDA_MERCHANT_ENABLED: "true", DATABASE_URL: "postgres://127.0.0.1:55432/senda_gateway_integration" });
let a, b;
const issue = (tenantId, scopes = ["catalog:read"]) =>
  createServiceCredential(aq, { tenantId, label: "integration", scopes });
const hash = key => hashServiceKey(key.token);
const call = async (pool, key, action = "catalog.list", args = {}) => {
  const response = await handleService(new Request("http://127.0.0.1/api/services", {
    method: "POST", headers: { authorization: "Bearer " + key.token, "content-type": "application/json" },
    body: JSON.stringify({ action, args })
  }), { env, queryFactory: async () => rows(pool) });
  return { status: response.status, body: await response.json() };
};
const quota = async key => aq("SELECT request_count,window_minute FROM senda_service_quota WHERE key_sha256=$1 ORDER BY window_minute", [hash(key)]);
const totalQuota = async key => (await quota(key)).reduce((n,x)=>n+x.request_count,0);
const audits = async tenant => aq("SELECT tenant_id,key_suffix,action,request_id,result_code,elapsed_ms FROM senda_service_audit WHERE tenant_id=$1 ORDER BY id", [tenant]);
const assertOk = x => { assert.equal(x.status, 200); assert.equal(x.body.financialExecution, false); };
const assertError = (x, status, code) => { assert.equal(x.status, status); assert.equal(x.body.code, code); };
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

before(async () => {
  const [db] = await aq("SELECT current_database() AS name, version() AS version");
  assert.equal(db.name, config.database);
  assert.match(db.version, /^PostgreSQL /);
  const [{ n }] = await aq("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'");
  assert.equal(n, 0, "Require a fresh disposable database, never reset an existing database");
  await aq(await readFile(new URL("../migrations/0012_senda_service_gateway.sql", import.meta.url), "utf8"));
  await aq(await readFile(new URL("../migrations/0013_senda_gateway_admission.sql", import.meta.url), "utf8"));
  await aq(await readFile(new URL("../migrations/0023_senda_commercial_api.sql", import.meta.url), "utf8"));
  await aq(await readFile(new URL("../migrations/0024_senda_merchant_invoices.sql", import.meta.url), "utf8"));
  await aq(await readFile(new URL("../migrations/0025_senda_merchant_events.sql", import.meta.url), "utf8"));
  await aq("CREATE ROLE gateway_it_runtime LOGIN PASSWORD 'integration-only-runtime'");
  await aq("GRANT USAGE ON SCHEMA public TO gateway_it_runtime");
  await aq("GRANT EXECUTE ON FUNCTION public.senda_gateway_admit(text,text,integer), public.senda_gateway_usage(text) TO gateway_it_runtime");
  await aq("GRANT EXECUTE ON FUNCTION public.senda_merchant_invoice(text,text,text,text,integer,text,text,bigint) TO gateway_it_runtime");
  await aq("GRANT EXECUTE ON FUNCTION public.senda_merchant_history(text,text,text,integer) TO gateway_it_runtime");
  await aq("GRANT INSERT ON senda_service_audit TO gateway_it_runtime");
  await aq("GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO gateway_it_runtime");
  a = runtime(); b = runtime();
  console.log("Database engine: " + db.version);
});
after(async () => { await Promise.allSettled([a?.end(), b?.end(), admin.end()]); });

test("real provisioning, hashed credential, scope and tenant attribution", async () => {
  const one = await issue("tenant-alpha");
  const two = await issue("tenant-beta", ["liquify:read"]);
  const [stored] = await aq("SELECT * FROM senda_service_credentials WHERE key_sha256=$1", [hash(one)]);
  assert.equal(stored.tenant_id, "tenant-alpha");
  assert.deepEqual(stored.scopes, ["catalog:read"]);
  assert.ok(!JSON.stringify(stored).includes(one.token));
  assertError(await call(a, two), 403, "SCOPE_DENIED");
  assertError(await call(a, one, "liquify.markets"), 403, "SCOPE_DENIED");
  assertError(await call(a, {token: "Z".repeat(43)}), 401, "UNAUTHORIZED");
  assertError(await call(a, one, "catalog.list", {tenantId:"tenant-beta"}), 400, "UNSUPPORTED_INPUT");
  const alpha = await call(a, one); assertOk(alpha);
  const beta = await call(b, two, "liquify.markets", {region:"mx"}); assertOk(beta);
  const ar = await audits("tenant-alpha"), br = await audits("tenant-beta");
  assert.deepEqual(ar.map(x=>x.result_code), ["UNSUPPORTED_INPUT", "OK"]);
  assert.equal(ar[1].request_id, alpha.body.requestId);
  assert.equal(br.length, 1); assert.equal(br[0].request_id, beta.body.requestId);
  assert.equal(br[0].key_suffix, hash(two).slice(-12));
  assert.equal(ar[1].key_suffix, hash(one).slice(-12));
  assert.equal(await totalQuota(one), 2);
  assert.equal(await totalQuota(two), 1);
  await assert.rejects(rows(a)("SELECT * FROM senda_service_audit"), e => e.code === "42501");
  await assert.rejects(rows(a)("UPDATE senda_service_credentials SET tenant_id='other'"), e => e.code === "42501");
});

test("100 concurrent requests across independent pools: exactly 60 admitted", {timeout: 90000}, async () => {
  const key = await issue("tenant-contention");
  const other = await issue("tenant-unrelated");
  // Real wall clock, not an injected time; start near the beginning of a minute.
  const [{ seconds }] = await aq("SELECT extract(second FROM clock_timestamp())::float8 AS seconds");
  if (seconds > 40) await pause(Math.ceil((60-seconds)*1000)+100);
  const results = await Promise.all(Array.from({length:100}, (_,i) => call(i%2 ? a:b,key)));
  const ok = results.filter(x=>x.status===200), denied = results.filter(x=>x.status===429);
  assert.equal(ok.length,60); assert.equal(denied.length,40);
  ok.forEach(assertOk); denied.forEach(x=>assertError(x,429,"RATE_LIMITED"));
  const q = await quota(key);
  assert.equal(q.length,1,"contention run crossed a real minute boundary");
  assert.equal(q[0].request_count,60);
  const audit = await audits("tenant-contention");
  assert.equal(audit.length,60);
  assert.deepEqual(new Set(audit.map(x=>x.request_id)), new Set(ok.map(x=>x.body.requestId)));
  assert.equal(new Set(audit.map(x=>x.request_id)).size,60);
  assert.ok(audit.every(x=>x.result_code==="OK" && x.key_suffix===hash(key).slice(-12)));
  assertOk(await call(b,other));
  assert.equal((await quota(other))[0].request_count,1);
  console.log("Contention receipt: 100 requests, 60 accepted, 40 limited, 60 committed audit rows");
});

test("previous minute exhaustion does not consume the current window", async () => {
  const key = await issue("tenant-rollover");
  const [{ seconds }] = await aq("SELECT extract(second FROM clock_timestamp())::float8 AS seconds");
  if (seconds > 55) await pause(Math.ceil((60-seconds)*1000)+100);
  await aq("INSERT INTO senda_service_quota VALUES ($1,date_trunc('minute',now())-interval '1 minute',60)",[hash(key)]);
  assertOk(await call(a,key));
  assert.deepEqual((await quota(key)).map(x=>x.request_count),[60,1]);
});

test("committed revocation blocks both pools, without new quota or audit", async () => {
  const key = await issue("tenant-revoked");
  assertOk(await call(a,key));
  assert.deepEqual(await revokeServiceCredential(aq,hash(key)),{revoked:true});
  assert.deepEqual(await revokeServiceCredential(aq,hash(key)),{revoked:false});
  const out = await Promise.all([call(a,key),call(b,key)]);
  out.forEach(x=>assertError(x,401,"UNAUTHORIZED"));
  assert.equal(await totalQuota(key),1);
  assert.equal((await audits("tenant-revoked")).length,1);
});

test("expiry enforced by PostgreSQL clock across pools", async () => {
  const key = await issue("tenant-expiring");
  assertOk(await call(a,key));
  await aq("UPDATE senda_service_credentials SET created_at=now()-interval '1 day',expires_at=now()+interval '300 milliseconds' WHERE key_sha256=$1",[hash(key)]);
  await aq("SELECT pg_sleep(0.5)");
  assertError(await call(a,key),401,"UNAUTHORIZED");
  assertError(await call(b,key),401,"UNAUTHORIZED");
  assert.equal(await totalQuota(key),1);
  assert.equal((await audits("tenant-expiring")).length,1);
});

test("database permission failures fail closed; restore and reconnect", async () => {
  const key = await issue("tenant-recovery");
  await aq("REVOKE EXECUTE ON FUNCTION public.senda_gateway_admit(text,text,integer) FROM gateway_it_runtime");
  try {
    assertError(await call(a,key),503,"AUTH_STORE_UNAVAILABLE");
    assert.equal((await quota(key)).length,0);
  } finally { await aq("GRANT EXECUTE ON FUNCTION public.senda_gateway_admit(text,text,integer) TO gateway_it_runtime"); }
  await aq("REVOKE INSERT ON senda_service_audit FROM gateway_it_runtime");
  try {
    assertError(await call(b,key),503,"AUDIT_UNAVAILABLE");
    assert.equal((await audits("tenant-recovery")).length,0);
    assert.equal((await quota(key)).reduce((n,x)=>n+x.request_count,0),1);
  } finally { await aq("GRANT INSERT ON senda_service_audit TO gateway_it_runtime"); }
  await a.end(); a = runtime();
  const recovered = await call(a,key); assertOk(recovered);
  assert.equal((await quota(key)).reduce((n,x)=>n+x.request_count,0),2);
  const committed = await audits("tenant-recovery");
  assert.equal(committed.length,1);
  assert.equal(committed[0].request_id,recovered.body.requestId);
  // Only an audit request UUID, never a credential, is passed to the restart check.
  await writeFile(process.env.RUNNER_TEMP ? process.env.RUNNER_TEMP+"/senda-gateway-audit-id" : "/tmp/senda-gateway-audit-id", recovered.body.requestId+"\n",{mode:0o600});
});

test("no financial execution even with valid credentials", async () => {
  const key = await issue("tenant-payment",["payments:prepare","agents:read"]);
  const pay = await call(a,key,"payments.usdc.request",{to:"7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs",cents:125});
  assertOk(pay);
  for (const k of ["signed","submitted","settled"]) assert.equal(pay.body.data[k],false);
  assertError(await call(b,key,"wallet.sign"),404,"ACTION_NOT_FOUND");
  const caps = await call(b,key,"agents.capabilities"); assertOk(caps);
  assert.equal(caps.body.data.autonomousSigning,false);
  const audit = await audits("tenant-payment");
  assert.equal(audit.length,2);
  assert.ok(!JSON.stringify(audit).includes(pay.body.data.recipient));
  assert.ok(!JSON.stringify(audit).includes(key.token));
});

test("gateway remains disabled without explicit test-local enablement", async () => {
  const response = await handleService(new Request("http://127.0.0.1/api/services",{method:"POST"}), {env:{}});
  assert.equal(response.status,503);
  assert.equal((await response.json()).code,"SERVICE_DISABLED");
});

test("commercial quota shared across keys, usage isolated, suspension and downgrade",async()=>{
 await setCommercialPlan(aq,{tenantId:"commercial-alpha",monthlyLimit:12,active:true});
 await setCommercialPlan(aq,{tenantId:"commercial-beta",monthlyLimit:5,active:true});
 const one=await issue("commercial-alpha",["catalog:read","usage:read"]);
 const two=await issue("commercial-alpha",["catalog:read","usage:read"]);
 const other=await issue("commercial-beta",["catalog:read","usage:read"]);
 const result=await Promise.all(Array.from({length:24},(_,i)=>call(i%2?a:b,i%2?one:two)));
 assert.equal(result.filter(x=>x.status===200).length,12);
 assert.equal(result.filter(x=>x.status===429&&x.body.code==="MONTHLY_QUOTA_EXCEEDED").length,12);
 assertOk(await call(a,other));
 for(const key of [one,two]){
  const u=await call(b,key,"usage.current");assertOk(u);
  assert.equal(u.body.data.admitted,12);assert.equal(u.body.data.remaining,0);
 }
 const u=await call(a,other,"usage.current");assertOk(u);
 assert.equal(u.body.data.admitted,1);assert.equal(u.body.data.remaining,4);
 assertError(await call(a,other,"usage.current",{tenantId:"commercial-alpha"}),400,"UNSUPPORTED_INPUT");
 await assert.rejects(rows(a)("SELECT * FROM public.senda_api_monthly_usage"),e=>e.code==="42501");
 await setCommercialPlan(aq,{tenantId:"commercial-alpha",monthlyLimit:5,active:true});
 assertError(await call(a,one),429,"MONTHLY_QUOTA_EXCEEDED");
 await setCommercialPlan(aq,{tenantId:"commercial-alpha",monthlyLimit:20,active:false});
 assertError(await call(a,two),403,"PLAN_SUSPENDED");
 assert.equal((await call(b,one,"usage.current")).body.data.active,false);
 await setCommercialPlan(aq,{tenantId:"commercial-alpha",monthlyLimit:20,active:true});
 assertOk(await call(a,two));
 assert.equal((await call(b,one,"usage.current")).body.data.admitted,13);
 console.log("Commercial receipt: 24 concurrent requests, 12 admitted across two keys; isolated usage and suspension verified");
});


test("merchant invoices: concurrent idempotency, immutable terms, tenant isolation and unique claims",async()=>{
 const scopes=["invoices:write","invoices:read","invoices:reconcile"];
 await setCommercialPlan(aq,{tenantId:"merchant-alpha",monthlyLimit:100,active:true});
 await setCommercialPlan(aq,{tenantId:"merchant-beta",monthlyLimit:100,active:true});
 const one=await issue("merchant-alpha",scopes),two=await issue("merchant-beta",scopes);
 const args={invoiceId:"order-12345",recipient:"11111111111111111111111111111111",cents:100};
 const out=await Promise.all(Array.from({length:12},(_,i)=>call(i%2?a:b,one,"payments.invoice.create",args)));
 out.forEach(assertOk);
 const ref=out[0].body.data.reference;
 assert.ok(out.every(x=>x.body.data.reference===ref));
 assertError(await call(a,one,"payments.invoice.create",{...args,cents:101}),409,"INVOICE_CONFLICT");
 assertError(await call(a,two,"payments.invoice.get",{invoiceId:args.invoiceId}),404,"INVOICE_NOT_FOUND");
 const other=await call(b,two,"payments.invoice.create",args);assertOk(other);assert.notEqual(other.body.data.reference,ref);
 await assert.rejects(rows(a)("SELECT * FROM public.senda_merchant_invoices"),e=>e.code==="42501");
 // Explicit synthetic SQL evidence tests uniqueness, not chain verification.
 const claim="1".repeat(64),sql="SELECT public.senda_merchant_invoice($1,$2,$3,$4,$5,$6,$7,$8) AS invoice";
 const bind=(key,reference)=>[hash(key),"reconcile",args.invoiceId,args.recipient,args.cents,reference,claim,"42"];
 const attempts=await Promise.allSettled([rows(a)(sql,bind(one,ref)),rows(b)(sql,bind(two,other.body.data.reference))]);
 assert.equal(attempts.filter(x=>x.status==="fulfilled").length,1);
 assert.equal(attempts.filter(x=>x.status==="rejected"&&x.reason.code==="23505").length,1);
 const winner=attempts[0].status==="fulfilled"?one:two;
 const loser=winner===one?two:one;
 const paid=await call(a,winner,"payments.invoice.reconcile",{invoiceId:args.invoiceId,signature:claim});assertOk(paid);
 assert.equal(paid.body.data.status,"reconciled");
 assert.equal((await call(b,loser,"payments.invoice.get",{invoiceId:args.invoiceId})).body.data.status,"awaiting-payment");
 await revokeServiceCredential(aq,hash(winner));
 await assert.rejects(rows(a)(sql,bind(winner,winner===one?ref:other.body.data.reference)),e=>e.code==="42501");
});


test("merchant event publication is atomic, replayable and tenant-isolated",async()=>{
 const scopes=["invoices:write","invoices:read","invoices:reconcile","invoices:events"];
 await setCommercialPlan(aq,{tenantId:"events-alpha",monthlyLimit:100,active:true});
 await setCommercialPlan(aq,{tenantId:"events-beta",monthlyLimit:100,active:true});
 const one=await issue("events-alpha",scopes),two=await issue("events-beta",scopes);
 const recipient="11111111111111111111111111111111";
 const ids=["order-event01","order-event02","order-event03"];
 const created=await Promise.all(ids.map((invoiceId,i)=>call(i%2?a:b,one,"payments.invoice.create",{invoiceId,recipient,cents:100})));
 created.forEach(assertOk);
 const sql="SELECT public.senda_merchant_invoice($1,$2,$3,$4,$5,$6,$7,$8) AS invoice";
 const args=(i)=>[hash(one),"reconcile",ids[i],recipient,100,created[i].body.data.reference,String(i+2).repeat(64),"42"];
 // Synthetic trusted-runtime SQL claims: database atomicity only, not blockchain proof.
 await Promise.all(ids.map((_,i)=>rows(i%2?a:b)(sql,args(i))));
 await rows(a)(sql,args(0)); // same claim must not create another event
 const first=await call(a,one,"payments.events.list",{after:"0",limit:2});assertOk(first);
 assert.deepEqual(first.body.data.items.map(x=>x.eventId),["1","2"]);
 const replay=await call(b,one,"payments.events.list",{after:"0",limit:2});assertOk(replay);
 assert.deepEqual(first.body.data,replay.body.data);
 const last=await call(b,one,"payments.events.list",{after:first.body.data.nextCursor,limit:2});assertOk(last);
 assert.deepEqual(last.body.data.items.map(x=>x.eventId),["3"]);
 assert.equal(new Set([...first.body.data.items,...last.body.data.items].map(x=>x.invoiceId)).size,3);
 const empty=await call(a,one,"payments.events.list",{after:"3"});assertOk(empty);
 assert.equal(empty.body.data.nextCursor,"3");assert.deepEqual(empty.body.data.items,[]);
 assert.deepEqual((await call(b,two,"payments.events.list")).body.data.items,[]);
 const list=await call(a,one,"payments.invoice.list",{limit:2});assertOk(list);
 assert.deepEqual(list.body.data.items.map(x=>x.invoiceId),ids.slice(0,2));
 const tail=await call(b,one,"payments.invoice.list",{after:list.body.data.nextCursor});assertOk(tail);
 assert.deepEqual(tail.body.data.items.map(x=>x.invoiceId),ids.slice(2));
 await assert.rejects(rows(a)("SELECT * FROM public.senda_merchant_events"),e=>e.code==="42501");
 await assert.rejects(rows(a)("UPDATE public.senda_merchant_event_counters SET last_seq=0"),e=>e.code==="42501");
 await revokeServiceCredential(aq,hash(one));
 assertError(await call(a,one,"payments.events.list"),401,"UNAUTHORIZED");
});
