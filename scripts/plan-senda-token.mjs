// Print a deterministic proposal; no RPC, credentials, or transaction.
import { createHash } from "node:crypto";
import { SENDA_POLICY, unlockSchedule } from "../src/lib/senda-tokenomics.mjs";
const policyHash = createHash("sha256").update(JSON.stringify(SENDA_POLICY)).digest("hex");
console.log(JSON.stringify({ policyHash, policy:SENDA_POLICY, onChainMint:null, schedule:[0,1,3,6,12,24,36,48].map(m=>unlockSchedule(SENDA_POLICY,m)) },null,2));
