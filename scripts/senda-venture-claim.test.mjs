import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {canonicalClaim,verifyClaim,inspectClaim} from "../src/lib/senda-venture-claim.mjs";
import {termsDigest,launchEligibility} from "../src/lib/senda-venture-rights.mjs";
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function b58(b){let n=BigInt("0x"+b.toString("hex")),s="";while(n){s=alphabet[Number(n%58n)]+s;n/=58n;}for(const a of b){if(a!==0)break;s="1"+s;}return s;}
const {privateKey,publicKey}=generateKeyPairSync("ed25519");
const wallet=b58(publicKey.export({format:"der",type:"spki"}).subarray(-32));
const now=1700000000000, parent="a".repeat(40),head="b".repeat(40);
const terms={version:1,name:"Model",symbol:"MODEL",license:"MIT",rights:"ACCESS",rightsText:"Access to hosted inference, subject to published limits.",decimals:6,wholeSupply:"1000000",allocations:[{label:"Treasury",bps:10000}]};
const claim={version:1,network:"devnet",provider:"github",repositoryId:"42",repository:"owner/model",branch:"main",sourceCommit:parent,wallet,termsHash:termsDigest(terms),nonce:"1".repeat(32),issuedAt:now-1000,expiresAt:now+60000};
claim.signature=sign(null,Buffer.from(canonicalClaim(claim)),privateKey).toString("hex");
const snapshot={repositoryId:"42",repository:"owner/model",defaultBranch:"main",commit:head};
test("signed repository claim binds wallet, terms, repository and parent",()=>{
 assert.equal(verifyClaim(claim,snapshot,parent,now).issuanceAuthorized,false);
 assert.throws(()=>verifyClaim({...claim,termsHash:"2".repeat(64)},snapshot,parent,now));
 assert.throws(()=>verifyClaim(claim,{...snapshot,repositoryId:"43"},parent,now));
 assert.throws(()=>verifyClaim(claim,snapshot,"c".repeat(40),now));
 assert.throws(()=>verifyClaim(claim,snapshot,parent,claim.expiresAt));
});
test("proof is read from pinned default branch and fails on head drift",async()=>{
 const body=Buffer.from(JSON.stringify(claim));let reads=0;
 const fetcher=async(url)=>({ok:true,json:async()=>url.includes("/contents/")?{type:"file",path:".senda/venture.json",encoding:"base64",size:body.length,content:body.toString("base64")}:url.includes("/commits/")?{sha:head,parents:[{sha:parent}]}:{id:42,private:false,full_name:"owner/model",default_branch:"main"}});
 assert.equal((await inspectClaim("owner/model",fetcher,now)).state,"REPO_WRITE_PROOF");
 await assert.rejects(inspectClaim("owner/model",async(url)=>{if(url.includes("/commits/")&&++reads===2)return {ok:true,json:async()=>({sha:parent})};return fetcher(url);},now));
});
test("rights digest changes with terms, allocation and supply gates fail closed",()=>{
 assert.notEqual(termsDigest(terms),termsDigest({...terms,rightsText:"Other"}));
 assert.throws(()=>termsDigest({...terms,allocations:[{label:"Treasury",bps:9999}]}));
 assert.throws(()=>termsDigest({...terms,wholeSupply:"99999999999999999999"}));
 assert.equal(launchEligibility({...terms,rights:"REVENUE"}).publicIssuance,false);
});
