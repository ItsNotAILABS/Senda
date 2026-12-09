import test from "node:test";
import assert from "node:assert/strict";
import {requireDevnet,DEVNET_GENESIS,testSupply,repoCoordinates,repositorySnapshot,validateMint} from "../src/lib/senda-ventures-core.mjs";
import {discoverRepository} from "../src/lib/senda-ventures-discovery.mjs";
const repo={id:42,private:false,full_name:"owner/project",default_branch:"main"};
const commit={sha:"a".repeat(40)};
test("network, integer supply and authority gates",()=>{
  assert.doesNotThrow(()=>requireDevnet(DEVNET_GENESIS));
  assert.throws(()=>requireDevnet("mainnet"));
  assert.equal(testSupply("1000000"),1000000000000n);
  for(const x of ["0","-1","1.1","1e6","1000000000",1]) assert.throws(()=>testSupply(x));
  const state={decimals:6,supply:1n,mintAuthority:null,freezeAuthority:null,isInitialized:true};
  validateMint(state,1n);
  assert.throws(()=>validateMint({...state,mintAuthority:"active"},1n));
  assert.throws(()=>validateMint(state,2n));
});
test("discovery never implies consent or a tradable token",async()=>{
  for(const x of ["https://github.com/owner/project","owner/..","../repo","owner/project/extra"]) assert.throws(()=>repoCoordinates(x));
  const snapshot=repositorySnapshot(repo,commit,"2026-12-08");
  assert.equal(snapshot.ownerConsent,"UNVERIFIED");
  assert.equal(snapshot.tradable,false);
  assert.equal(snapshot.tokenMint,null);
  const result=await discoverRepository("owner/project",async(url)=>({ok:true,json:async()=>url.endsWith("/commits/main")?commit:repo}));
  assert.equal(result.commit,commit.sha);
  await assert.rejects(discoverRepository("owner/project",async()=>({ok:true,json:async()=>({...repo,full_name:"other/project"})})));
  await assert.rejects(discoverRepository("owner/project",async()=>({ok:false,status:429})));
  assert.throws(()=>repositorySnapshot({...repo,private:true},commit,"now"));
});
