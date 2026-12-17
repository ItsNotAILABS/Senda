// Typed evidence, net score and bounded review budget,
// proof ledger. The scores are non-monetary integer review units, never token prices.
import { createHash } from "node:crypto";
const hash = x => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const digest = x => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const score = x => {
  if (!Number.isSafeInteger(x) || x < 0 || x > 500) throw Error("Score outside 0..500");
  return BigInt(x);
};
export function evidenceScore(r) {
  if (!r || r.version !== 1 || !digest(r.evidenceHash) || !digest(r.subjectHash) ||
      !["service", "integration", "agent_work", "software_release"].includes(r.kind)) throw Error("Invalid evidence");
  const confidence = score(r.confidence);
  const net = ["decisionQuality", "actionability", "riskControl", "reuse", "learning", "compression"]
    .reduce((n, k) => n + score(r[k]), 0n) - score(r.waste);
  return (net > 0n ? net : 0n) * confidence / 500n;
}
// Use exact largest-remainder allocation instead of float rounding,
// which could assign negative budgets. Inputs are independently assessed evidence,
// not accepted self-reports. Result is a REVIEW priority allocation, not a payment.
export function reviewBudget(total, evidence) {
  if (!Number.isSafeInteger(total) || total < 0 || total > 1e9 ||
      !Array.isArray(evidence) || evidence.length > 1000) throw Error("Invalid review budget");
  const seen = new Set();
  const rows = evidence.map(r => {
    const weight = evidenceScore(r);
    if (seen.has(r.evidenceHash)) throw Error("Duplicate evidence");
    seen.add(r.evidenceHash);
    return {id:r.evidenceHash, weight};
  });
  const sum = rows.reduce((a,r) => a+r.weight, 0n);
  if (sum === 0n) return {allocated:0, unallocated:total, rows:rows.map(r=>({id:r.id, units:0}))};
  const ranked = rows.map(r => ({id:r.id, units:BigInt(total)*r.weight/sum, remainder:BigInt(total)*r.weight%sum}))
    .sort((a,b) => a.remainder===b.remainder ? (a.id<b.id?-1:1) : a.remainder>b.remainder?-1:1);
  const residue = BigInt(total) - ranked.reduce((a,r)=>a+r.units,0n);
  for(let i=0;i<Number(residue);i++) ranked[i].units++;
  return {allocated:total, unallocated:0, rows:ranked.sort((a,b)=>a.id<b.id?-1:1).map(r=>({id:r.id,units:Number(r.units)}))};
}
export function proofReceipt(evidence, previous = "GENESIS") {
  if (previous !== "GENESIS" && !digest(previous)) throw Error("Invalid previous proof hash");
  const value = evidenceScore(evidence);
  const payload = [1,evidence.kind,evidence.subjectHash,evidence.evidenceHash,
    ...["decisionQuality","actionability","riskControl","reuse","learning","compression","waste","confidence"].map(k=>evidence[k]),
    value.toString(),previous];
  return {payload, hash:hash(["TOKENOMICS_EVIDENCE_V1",payload]), plane:"proof_settlement",
    transfersAuthorized:false};
}
export function verifyProofChain(evidence, receipts) {
  if (!Array.isArray(evidence)||!Array.isArray(receipts)||evidence.length!==receipts.length) return false;
  const seen=new Set(); let previous="GENESIS";
  try {
    for (let i=0;i<evidence.length;i++) {
      if(seen.has(evidence[i].evidenceHash)) return false;
      seen.add(evidence[i].evidenceHash);
      const expected=proofReceipt(evidence[i],previous);
      const actual=receipts[i];
      if(expected.hash!==actual?.hash || JSON.stringify(expected.payload)!==JSON.stringify(actual.payload) ||
          actual.transfersAuthorized!==false||actual.plane!==expected.plane) return false;
      previous=expected.hash;
    }
  } catch {return false;}
  return true;
}
