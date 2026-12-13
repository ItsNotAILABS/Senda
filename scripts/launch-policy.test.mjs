import test from "node:test";
import assert from "node:assert/strict";
import {verifyAdmin,authorizeLaunch} from "../src/lib/launch-policy.mjs";
import {termsDigest} from "../src/lib/senda-venture-rights.mjs";
const token="t".repeat(30),repository="owner/project",repositoryId="42",sourceCommit="a".repeat(40),wallet="test-wallet";
const terms={version:1,name:"Project",symbol:"PROJ",license:"MIT",rights:"ACCESS",rightsText:"Defined service access",decimals:6,wholeSupply:"1000",allocations:[{label:"Owner",bps:10000}]};
const manifest={provider:"github",repository,repositoryId,commit:sourceCommit,terms};
const evidence={state:"SOURCE_VERIFIED",repositoryId,commit:sourceCommit,manifestHash:"b".repeat(64)};
const proof={state:"REPO_WRITE_PROOF",wallet,repository,repositoryId,sourceCommit,proofCommit:"c".repeat(40),proofHash:"d".repeat(64),termsHash:termsDigest(terms),expiresAt:2000};
const admin={repository,repositoryId,githubUserId:"8"};
const input={manifest,evidence,proof,admin,wallet,now:1000};
test("admin identity must come from authenticated GitHub response",async()=>{
 const fetcher=async(url,options)=>{assert.equal(options.headers.Authorization,"Bearer "+token);return {ok:true,json:async()=>url.endsWith("/user")?{id:8,login:"owner"}:{id:42,full_name:repository,private:false,permissions:{admin:true},default_branch:"main"}}};
 assert.equal((await verifyAdmin(repository,token,fetcher)).githubUserId,"8");
 await assert.rejects(verifyAdmin(repository,token,async url=>({ok:true,json:async()=>url.endsWith("/user")?{id:8,login:"owner"}:{id:42,full_name:repository,private:false,permissions:{admin:false}}})));
});
test("launch binds verified repo, wallet, rights and source",()=>{
 const x=authorizeLaunch(input);assert.equal(x.rawSupply,"1000000000");assert.equal(x.publicIssuance,false);assert.equal(x.intentHash.length,64);
 for(const changed of [{wallet:"other"},{now:2000},{admin:{...admin,repositoryId:"43"}},{evidence:{...evidence,commit:"e".repeat(40)}},{proof:{...proof,termsHash:"f".repeat(64)}}])assert.throws(()=>authorizeLaunch({...input,...changed}));
});
