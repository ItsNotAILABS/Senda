import test from "node:test";
import assert from "node:assert/strict";
import {catalog,markets,rails} from "../services/senda-gateway/registry.mjs";
import {authorizeService,dispatchService,scopeFor} from "../services/senda-gateway/core.mjs";
import {handleService} from "../services/senda-gateway/handler.mjs";
import {createSendaServicesClient} from "../services/senda-gateway/sdk/client.mjs";
const TOKEN="A".repeat(43);
const WALLET="7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs";
const env={SENDA_SERVICES_ENABLED:"true",DATABASE_URL:"postgres://test/unused"};
function store(scopes=["catalog:read"],failAudit=false,limit=false){
 const queries=[];const query=async(sql,args)=>{
  queries.push({sql,args});
  if(sql.includes("senda_gateway_admit"))return [{tenant_id:"tenant-1",
   result_code:!scopes.includes(args[1])?"SCOPE_DENIED":limit?"RATE_LIMITED":"OK"}];
  if(sql.includes("senda_service_audit")){if(failAudit)throw Error("db");return [];}
  throw Error("Unexpected SQL");
 };
 return {query,queries};
}
function request(action="catalog.list",args={}){
 return new Request("https://senda.pocketnova.app/api/services",{
 method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+TOKEN},
 body:JSON.stringify({action,args})});
}
test("registry is accurate and no fiat capability is live",()=>{
 const c=catalog({});assert.equal(c.fiatPayout,"disabled");
 assert.equal(c.agentSigning,"disabled");
 assert.equal(scopeFor("wallet.sign"),null);
 assert.equal(markets({region:"mx"}).length,1);
 assert.ok(rails({marketId:"mx"}).some(x=>x.id==="bitso"));
});
test("atomic key scope and quota checks",async()=>{
 const s=store();const p=await authorizeService({query:s.query,token:TOKEN,scope:"catalog:read"});
 assert.equal(p.tenantId,"tenant-1");
 assert.equal(p.keyHash.length,64);
 await assert.rejects(authorizeService({query:s.query,token:TOKEN,scope:"payments:prepare"}),x=>x.status===403);
 await assert.rejects(authorizeService({query:store(undefined,false,true).query,token:TOKEN,scope:"catalog:read"}),x=>x.status===429);
 assert.ok(!JSON.stringify(s.queries).includes(TOKEN));
});
test("unsigned USDC payment and no payment execution",async()=>{
 const p=await dispatchService("payments.usdc.request",{to:WALLET,cents:125});
 assert.equal(p.signed,false);assert.equal(p.submitted,false);assert.equal(p.settled,false);
 assert.ok(p.uri.includes("amount=1.25"));
 await assert.rejects(dispatchService("payments.usdc.request",{to:WALLET,cents:125,secret:"bad"}),x=>x.status===400);
});
test("HTTP auth, rate limit, audit before response, no signing",async()=>{
 const s=store();const r=await handleService(request(),{env,queryFactory:async()=>s.query});
 assert.equal(r.status,200);
 const data=await r.json();assert.equal(data.financialExecution,false);
 assert.ok(s.queries.some(x=>x.sql.includes("senda_service_audit")));
 const bad=await handleService(request(),{env,queryFactory:async()=>store(["other"]).query});
 assert.equal(bad.status,403);
 const audit=await handleService(request(),{env,queryFactory:async()=>store(undefined,true).query});
 assert.equal(audit.status,503);
 const off=await handleService(request(),{env:{}});
 assert.equal(off.status,503);
});
test("SDK allowlists commands and verifies non-executing envelope",async()=>{
 const client=createSendaServicesClient({origin:"https://senda.pocketnova.app",serviceToken:TOKEN,
 fetchImpl:async(url,init)=>{assert.equal(new URL(url).pathname,"/api/services");
  const x=JSON.parse(init.body);return {ok:true,json:async()=>({ok:true,
  schema:"senda.services.response.v1",action:x.action,financialExecution:false,data:{ok:true}})};}});
 assert.deepEqual(await client.catalog(),{ok:true});
 await assert.rejects(client.call("wallet.sign"),/NOT_ALLOWED/);
 assert.throws(()=>createSendaServicesClient({origin:"http://evil.example",serviceToken:TOKEN}),/ORIGIN_INVALID/);
});

test("admission uses one SQL statement and rejects malformed database responses",async()=>{
 const s=store();await authorizeService({query:s.query,token:TOKEN,scope:"catalog:read"});
 assert.equal(s.queries.length,1);
 assert.match(s.queries[0].sql,/senda_gateway_admit/);
 await assert.rejects(authorizeService({query:async()=>[],token:TOKEN,scope:"catalog:read"}),e=>e.status===503);
 await assert.rejects(authorizeService({query:async()=>[{tenant_id:"tenant-1",result_code:"UNKNOWN"}],token:TOKEN,scope:"catalog:read"}),e=>e.status===503);
 await assert.rejects(authorizeService({query:s.query,token:TOKEN,scope:"catalog:read",limit:61}),e=>e.status===503);
});
