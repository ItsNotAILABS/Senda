import {createHash,createPublicKey,verify} from "node:crypto";
import {repoCoordinates} from "./senda-ventures-core.mjs";
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
export const CLAIM_PATH=".senda/venture.json";
function keyBytes(s) {
 if(typeof s!=="string"||s.length<32||s.length>44)throw Error("Invalid wallet");
 let n=0n;for(const c of s){const i=ALPHABET.indexOf(c);if(i<0)throw Error("Invalid wallet");n=n*58n+BigInt(i);}
 let h=n.toString(16);if(h.length%2)h="0"+h;
 const b=Buffer.concat([Buffer.alloc(s.match(/^1*/)[0].length),n===0n?Buffer.alloc(0):Buffer.from(h,"hex")]);
 if(b.length!==32)throw Error("Invalid wallet");return b;
}
export function canonicalClaim(x) {
 if(!x||x.version!==1||x.network!=="devnet"||x.provider!=="github"||
 !/^[1-9][0-9]{0,19}$/.test(x.repositoryId)||typeof x.repositoryId!=="string"||
 !/^[a-f0-9]{40}$/.test(x.sourceCommit)||typeof x.branch!=="string"||!x.branch||x.branch.length>200||
 !/^[a-f0-9]{64}$/.test(x.termsHash)||!/^[a-f0-9]{32}$/.test(x.nonce)||
 !Number.isSafeInteger(x.expiresAt)||!Number.isSafeInteger(x.issuedAt)||
 x.expiresAt<=x.issuedAt||x.expiresAt-x.issuedAt>86400000)throw Error("Invalid claim");
 repoCoordinates(x.repository);keyBytes(x.wallet);
 return JSON.stringify(["SENDA_VENTURE_CLAIM_V1",x.network,x.provider,x.repositoryId,x.repository,x.branch,x.sourceCommit,x.wallet,x.termsHash,x.nonce,x.issuedAt,x.expiresAt]);
}
export function verifyClaim(x,snapshot,parentSha,now=Date.now()) {
 const message=canonicalClaim(x);
 if(x.repositoryId!==snapshot.repositoryId||x.repository!==snapshot.repository||x.branch!==snapshot.defaultBranch||
 x.sourceCommit!==parentSha||x.issuedAt>now||x.expiresAt<=now)throw Error("Claim not bound to current repository head or expired");
 if(typeof x.signature!=="string"||!/^[a-f0-9]{128}$/.test(x.signature))throw Error("Invalid signature");
 const key=createPublicKey({key:Buffer.concat([Buffer.from("302a300506032b6570032100","hex"),keyBytes(x.wallet)]),format:"der",type:"spki"});
 if(!verify(null,Buffer.from(message),key,Buffer.from(x.signature,"hex")))throw Error("Wallet signature invalid");
 return {state:"REPO_WRITE_PROOF" ,wallet:x.wallet,repositoryId:x.repositoryId,repository:x.repository,proofCommit:snapshot.commit,sourceCommit:x.sourceCommit,termsHash:x.termsHash,proofHash:createHash("sha256").update(message).digest("hex"),expiresAt:x.expiresAt,adminVerified:false,issuanceAuthorized:false};
}
export async function inspectClaim(coordinates,fetcher=fetch,now=Date.now()) {
 const {owner,repo}=repoCoordinates(coordinates);
 const base="https://api.github.com/repos/"+encodeURIComponent(owner)+"/"+encodeURIComponent(repo);
 const read=async(path)=>{
 const r=await fetcher(base+path,{headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("GitHub proof unavailable");return r.json();};
 const info=await read("");
 if(info.private!==false||!Number.isSafeInteger(info.id)||info.id<1||info.full_name?.toLowerCase()!==(owner+"/"+repo).toLowerCase()||typeof info.default_branch!=="string"||!info.default_branch)throw Error("Repository mismatch");
 const head=await read("/commits/"+encodeURIComponent(info.default_branch));
 if(!/^[a-f0-9]{40}$/.test(head.sha)||head.parents?.length!==1||!/^[a-f0-9]{40}$/.test(head.parents[0].sha))throw Error("Proof requires a single-parent commit");
 const file=await read("/contents/"+CLAIM_PATH+"?ref="+head.sha);
 if(file.type!=="file"||file.path!==CLAIM_PATH||file.encoding!=="base64"||!Number.isInteger(file.size)||file.size<1||file.size>8192||typeof file.content!=="string"||file.content.length>12000)throw Error("Invalid proof file");
 const bytes=Buffer.from(file.content,"base64");if(bytes.length!==file.size)throw Error("Invalid proof length");
 const result=verifyClaim(JSON.parse(bytes.toString("utf8")),{repositoryId:String(info.id),repository:info.full_name,defaultBranch:info.default_branch,commit:head.sha},head.parents[0].sha,now);
 const current=await read("/commits/"+encodeURIComponent(info.default_branch));
 if(current.sha!==head.sha)throw Error("Repository changed during verification");
 return result;
}
