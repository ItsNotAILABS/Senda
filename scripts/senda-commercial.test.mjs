import test from "node:test";
import assert from "node:assert/strict";
import {readCommercialUsage,setCommercialPlan,validatePlan} from "../services/senda-gateway/commercial.mjs";
import {dispatchService,authorizeService,scopeFor} from "../services/senda-gateway/core.mjs";
import {handleService} from "../services/senda-gateway/handler.mjs";
const keyHash="a".repeat(64),token="X".repeat(43);
const row={month_utc:"2026-12-01",monthly_limit:100,admitted:101,active:true};
test("plan validation and no usage reset on plan changes",async()=>{
 assert.throws(()=>validatePlan({tenantId:"../../x",monthlyLimit:1,active:true}));
 assert.throws(()=>validatePlan({tenantId:"acme",monthlyLimit:0,active:true}));
 let stmt;await setCommercialPlan(async(sql,args)=>{stmt=sql;assert.deepEqual(args,["acme",500,true]);},{tenantId:"acme",monthlyLimit:500,active:true});
 assert.match(stmt,/ON CONFLICT/);assert.ok(!stmt.includes("monthly_usage"));
});
test("usage is credential-bound, clamps remaining after downgrade",async()=>{
 const result=await readCommercialUsage(async(sql,args)=>{assert.match(sql,/senda_gateway_usage/);assert.deepEqual(args,[keyHash]);return [row];},keyHash);
 assert.equal(result.remaining,0);assert.equal(result.billingEnabled,false);
 await assert.rejects(readCommercialUsage(async()=>[{...row,admitted:-1}],keyHash));
 assert.equal(await readCommercialUsage(async()=>[],keyHash),null);
});
test("commercial scope, quota and suspension responses",async()=>{
 for(const [code,status] of [["PLAN_SUSPENDED",403],["MONTHLY_QUOTA_EXCEEDED",429]])await assert.rejects(authorizeService({query:async()=>[{result_code:code}],token,scope:"catalog:read"}),e=>e.code===code&&e.status===status);
 assert.equal(scopeFor("usage.current"),"usage:read");assert.equal(scopeFor("markets.quote"),"markets:quote");
 await assert.rejects(dispatchService("usage.current",{tenantId:"other"}),e=>e.status===400);
 await assert.rejects(dispatchService("usage.current",{}),e=>e.status===403);
 await assert.rejects(dispatchService("markets.quote",{network:"unknown",quote:{}}),e=>e.code==="UNSUPPORTED_NETWORK");
 await assert.rejects(dispatchService("markets.quote",{network:"ethereum-mainnet",quote:{origin:"https://evil.example"}}),e=>e.code==="UNSUPPORTED_INPUT");
});
test("HTTP usage derives credentials from auth, audits and rejects tenant selection",async()=>{
 const seen=[];const query=async(sql,args)=>{seen.push([sql,args]);if(sql.includes("gateway_admit"))return [{tenant_id:"customer",result_code:"OK"}];if(sql.includes("gateway_usage"))return [row];if(sql.includes("service_audit"))return [];throw Error("unexpected");};
 const request=new Request("https://senda.example/api/services",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({action:"usage.current",args:{}})});
 const response=await handleService(request,{env:{SENDA_SERVICES_ENABLED:"true",DATABASE_URL:"postgres://unused"},queryFactory:async()=>query});
 assert.equal(response.status,200);const body=await response.json();assert.equal(body.data.admitted,101);assert.equal(body.financialExecution,false);
 assert.equal(seen[0][1][0],seen[1][1][0]);assert.ok(!JSON.stringify(seen).includes(token));
});
