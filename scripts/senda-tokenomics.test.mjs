import { test } from "node:test";
import assert from "node:assert/strict";
import { SENDA_POLICY as p, validatePolicy, unlockSchedule, formatAtoms } from "../src/lib/senda-tokenomics.mjs";
import { evidenceScore, reviewBudget, proofReceipt, verifyProofChain } from "../src/lib/tokenomics-proof.mjs";
const copy = () => structuredClone(p);
const e = (i, patch={}) => ({version:1,kind:"software_release",subjectHash:"a".repeat(64),evidenceHash:i.toString(16).padStart(64,"0"),
  decisionQuality:400,actionability:300,riskControl:500,reuse:300,learning:200,compression:100,waste:100,confidence:500,...patch});
test("genesis exactly 100m, 10m planned TGE, 90m locked",()=>{
  const s=unlockSchedule(p,0); assert.equal(s.supplyAtoms,"100000000000000"); assert.equal(s.unlockedAtoms,"10000000000000");
  assert.equal(s.lockedAtoms,"90000000000000"); assert.equal(formatAtoms(s.supplyAtoms,p.decimals),"100,000,000");
  assert.equal(formatAtoms("1000001",6),"1.000001");assert.equal(formatAtoms("1",0),"1");
});
test("vesting conservation, monotonic, bounded for every month",()=>{
  let last=0n;
  for(let m=0;m<=120;m++){let s=unlockSchedule(p,m),n=BigInt(s.unlockedAtoms);
    assert.ok(n>=last); assert.equal(n+BigInt(s.lockedAtoms),BigInt(p.supplyAtoms));
    for(const a of s.allocations) assert.equal(BigInt(a.unlockedAtoms)+BigInt(a.lockedAtoms),BigInt(a.amountAtoms));
    last=n;
  }
  assert.equal(last,BigInt(p.supplyAtoms));
});
test("team cliff and finalization",()=>{
  const team=m=>unlockSchedule(p,m).allocations.find(a=>a.id==="team").unlockedAtoms;
  assert.equal(team(11),"0"); assert.equal(team(12),"3750000000000"); assert.equal(team(48),"15000000000000");
});
test("reject unbalanced, overflow, fractional, duplicate, invalid schedule and authority",()=>{
  for(const modify of [x=>x.allocations[0].bps++,x=>x.supplyAtoms="18446744073709551616",x=>x.supplyAtoms="1",
    x=>x.allocations[1].id=x.allocations[0].id,x=>x.allocations[0].tgeAtoms=x.supplyAtoms,x=>x.allocations[0].endMonths=0,
    x=>x.freezeAuthority="OPERATOR",x=>x.approval="APPROVED",x=>x.decimals=-1]){const q=copy();modify(q);assert.throws(()=>validatePolicy(q));}
  assert.throws(()=>unlockSchedule(p,-1));assert.throws(()=>unlockSchedule(p,1.5));
});
test("score is bounded, confidence weighted and non-monetary",()=>{
  assert.equal(evidenceScore(e(1)),1700n); assert.equal(evidenceScore(e(2,{confidence:250})),850n);
  assert.equal(evidenceScore(e(3,{confidence:0})),0n);assert.throws(()=>evidenceScore(e(1,{waste:-1})));
});
test("largest remainder deterministic and never negative for tiny budgets",()=>{
  const list=Array.from({length:30},(_,i)=>e(i+1));
  for(let n=0;n<100;n++){const a=reviewBudget(n,list);assert.equal(a.rows.reduce((v,r)=>v+r.units,0),n);
    assert.ok(a.rows.every(r=>r.units>=0));assert.deepEqual(a,reviewBudget(n,list.slice().reverse()));}
  assert.deepEqual(reviewBudget(99,[e(1,{confidence:0})]).unallocated,99);
  assert.throws(()=>reviewBudget(5,[e(1),e(1)]));
});
test("proof chain integrity, tamper and replay",()=>{
  const evidence=[e(1),e(2)],one=proofReceipt(evidence[0]),two=proofReceipt(evidence[1],one.hash);
  assert.equal(verifyProofChain(evidence,[one,two]),true);
  assert.equal(verifyProofChain(evidence,[one,{...two,transfersAuthorized:true}]),false);
  assert.equal(verifyProofChain([e(1),e(2,{confidence:400})],[one,two]),false);
  assert.equal(verifyProofChain([e(1),e(1)],[one,proofReceipt(e(1),one.hash)]),false);
});
