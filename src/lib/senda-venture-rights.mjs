import {createHash} from "node:crypto";
const MAX_U64=(1n<<64n)-1n;
export function canonicalTerms(t) {
 if(!t||t.version!==1||typeof t.name!=="string"||!t.name.trim()||Buffer.byteLength(t.name)>32||
 typeof t.symbol!=="string"||!/^[A-Z0-9]{2,10}$/.test(t.symbol)||
 typeof t.license!=="string"||!t.license.trim()||t.license.length>100||
 typeof t.rightsText!=="string"||!t.rightsText.trim()||t.rightsText.length>4000||
 !["ACCESS","GOVERNANCE","REVENUE"].includes(t.rights)||!Number.isInteger(t.decimals)||t.decimals<0||t.decimals>9||
 typeof t.wholeSupply!=="string"||!/^[1-9][0-9]{0,19}$/.test(t.wholeSupply))throw Error("Invalid terms");
 const raw=BigInt(t.wholeSupply)*10n**BigInt(t.decimals);
 if(raw>MAX_U64)throw Error("Supply overflows SPL u64");
 if(!Array.isArray(t.allocations)||t.allocations.length<1||t.allocations.length>20)throw Error("Invalid allocations");
 let total=0;const labels=new Set();for(const a of t.allocations){
 if(typeof a.label!=="string"||!a.label.trim()||a.label.length>80||labels.has(a.label)||!Number.isInteger(a.bps)||a.bps<1||a.bps>10000)throw Error("Invalid allocation");
 labels.add(a.label);total+=a.bps;}
 if(total!==10000)throw Error("Allocations must sum to 10000 basis points");
 return JSON.stringify(["SENDA_VENTURE_TERMS_V1",t.name,t.symbol,t.license,t.rights,t.rightsText,t.decimals,t.wholeSupply,t.allocations.map(a=>[a.label,a.bps])]);
}
export function termsDigest(t){return createHash("sha256").update(canonicalTerms(t)).digest("hex");}
export function launchEligibility(t){canonicalTerms(t);return {termsHash:termsDigest(t),publicIssuance:false,reason:t.rights==="REVENUE"?"Economic rights require legal and settlement review":"Registry, rights enforcement and release approval required"};}
