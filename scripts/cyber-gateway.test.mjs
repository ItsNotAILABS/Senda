import test from "node:test";
import assert from "node:assert/strict";
import {dispatchService,scopeFor} from "../services/senda-gateway/core.mjs";
import {catalog} from "../services/senda-gateway/registry.mjs";
import {validateProvisioning} from "../services/senda-gateway/provision.mjs";
import {createSendaServicesClient} from "../services/senda-gateway/sdk/client.mjs";
const input={input:"USDC",output:"WETH",amount:"1000000",gasPriceWei:"10000000000",slippageBps:50};
test("CYBER has an independent scope and never grants financial execution",async()=>{
 assert.equal(scopeFor("cyber.compare"),"cyber:quote");
 assert.equal(scopeFor("cyber.execute"),null);
 assert.equal(catalog().services.find(x=>x.id==="cyber").execution,"disabled");
 assert.deepEqual(validateProvisioning({tenantId:"t",label:"test",scopes:["cyber:quote"]}).scopes,["cyber:quote"]);
 await assert.rejects(dispatchService("cyber.compare",{...input,origin:"https://evil.example"}),/UNSUPPORTED_INPUT/);
 await assert.rejects(dispatchService("cyber.compare",{...input,input:"SOL"}),/INVALID_CYBER_QUOTE_REQUEST/);
 await assert.rejects(dispatchService("cyber.compare",input,{env:{},fetchImpl:async()=>{throw Error("must not fetch");}}),/CYBER_QUOTE_UNAVAILABLE/);
});
test("SDK preserves gateway action and quote-only response contract",async()=>{
 const client=createSendaServicesClient({origin:"https://senda.example",serviceToken:"a".repeat(32),fetchImpl:async(url,opts)=>{
  assert.equal(JSON.parse(opts.body).action,"cyber.compare");assert.deepEqual(JSON.parse(opts.body).args,input);
  return Response.json({ok:true,schema:"senda.services.response.v1",action:"cyber.compare",financialExecution:false,data:{executionEnabled:false}});
 }});
 assert.deepEqual(await client.cyberCompare(input),{executionEnabled:false});
});
