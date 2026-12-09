import {createHash} from "node:crypto";
import {repoCoordinates} from "./senda-ventures-core.mjs";
import {termsDigest} from "./senda-venture-rights.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
const text=(s,n)=>typeof s==="string"&&s.trim().length>0&&s.length<=n;
export function artifactPath(p){
 if(!text(p,240)||!p.split("/").every(x=>/^[A-Za-z0-9_.-]{1,100}$/.test(x)&&x!=="."&&x!==".."))throw Error("Invalid artifact path");
 return p;
}
export function normalizeManifest(m){
 if(!m||m.version!==1||!["github","kiln_git"].includes(m.provider)||!text(m.repository,140)||!text(m.repositoryId,100)||
 !/^[a-f0-9]{40}$/.test(m.commit)||!["software","model","api","agent","protocol"].includes(m.kind)||
 !text(m.description,2000)||!Array.isArray(m.artifacts)||m.artifacts.length<1||m.artifacts.length>8)throw Error("Invalid release manifest");
 if(m.provider==="github"){repoCoordinates(m.repository);if(!/^[1-9][0-9]{0,19}$/.test(m.repositoryId))throw Error("Invalid GitHub identity");}
 const seen=new Set();
 const artifacts=m.artifacts.map(a=>{
 const path=artifactPath(a.path);
 if(seen.has(path)||typeof a.sha256!=="string"||!/^[a-f0-9]{64}$/.test(a.sha256)||!Number.isSafeInteger(a.bytes)||a.bytes<1||a.bytes>262144)throw Error("Invalid artifact commitment");
 seen.add(path);return {path,sha256:a.sha256,bytes:a.bytes};
 }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 if(artifacts.reduce((n,a)=>n+a.bytes,0)>524288)throw Error("Release proof exceeds 512 KiB");
 return {version:1,provider:m.provider,repository:m.repository,repositoryId:m.repositoryId,commit:m.commit,kind:m.kind,description:m.description,termsHash:termsDigest(m.terms),artifacts};
}
export function manifestDigest(m){return hash(JSON.stringify(["SENDA_SOFTWARE_RELEASE_V1",normalizeManifest(m)]));}
export function verifyArtifact(a,bytes){
 if(bytes.length!==a.bytes||hash(bytes)!==a.sha256)throw Error("Artifact content mismatch: "+a.path);
 return {path:a.path,bytes:a.bytes,sha256:a.sha256};
}
export async function verifyGithubRelease(m,fetcher=fetch){
 const x=normalizeManifest(m);
 if(x.provider!=="github")throw Error("KIlN_git adapter not configured");
 const {owner,repo}=repoCoordinates(x.repository);
 const base="https://api.github.com/repos/"+encodeURIComponent(owner)+"/"+encodeURIComponent(repo);
 const read=async(path)=>{
 const r=await fetcher(base+path,{headers:{Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28"},redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("GitHub source unavailable: "+r.status);
 return r.json();
 };
 const info=await read("");
 if(info.private!==false||!Number.isSafeInteger(info.id)||String(info.id)!==x.repositoryId||info.full_name!==x.repository)throw Error("Repository identity mismatch");
 const commit=await read("/commits/"+x.commit);
 if(commit.sha!==x.commit)throw Error("Commit mismatch");
 const verified=[];
 for(const a of x.artifacts){
 const file=await read("/contents/"+a.path.split("/").map(encodeURIComponent).join("/")+"?ref="+x.commit);
 if(file.type!=="file"||file.path!==a.path||file.encoding!=="base64"||file.size!==a.bytes||typeof file.content!=="string"||file.content.length>400000)throw Error("Artifact unavailable or invalid");
 const bytes=Buffer.from(file.content,"base64");
 const blob=createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 if(blob!==file.sha)throw Error("Git blob mismatch");
 verified.push(verifyArtifact(a,bytes));
 }
 return {state:"SOURCE_VERIFIED",manifestHash:manifestDigest(m),repositoryId:x.repositoryId,commit:x.commit,artifacts:verified,observedAt:new Date().toISOString(),buildVerified:false,adminVerified:false,issuanceAuthorized:false};
}
