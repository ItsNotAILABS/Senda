import {createHash} from "node:crypto";
import {repoCoordinates} from "./senda-ventures-core.mjs";
import {inspectClaim} from "./senda-venture-claim.mjs";
import {termsDigest} from "./senda-venture-rights.mjs";
import {verifyGithubRelease} from "./senda-software-manifest.mjs";
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export async function verifyAdmin(repository,token,fetcher=fetch){
 if(typeof token!=="string"||token.length<20||token.length>500||/[\r\n]/.test(token))throw Error("A scoped GitHub user token is required");
 const {owner,repo}=repoCoordinates(repository);
 const read=async path=>{
 const r=await fetcher("https://api.github.com"+path,{headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28"},redirect:"error",signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error("GitHub authority check failed: "+r.status);
 return r.json();
 };
 const user=await read("/user");
 if(!Number.isSafeInteger(user.id)||user.id<1||typeof user.login!=="string"||!user.login)throw Error("Authenticated user unavailable");
 const data=await read("/repos/"+encodeURIComponent(owner)+"/"+encodeURIComponent(repo));
 if(data.private!==false||data.permissions?.admin!==true||data.full_name!==repository||!Number.isSafeInteger(data.id)||data.id<1)throw Error("Repository admin access required");
 return {repository,repositoryId:String(data.id),githubUserId:String(user.id),githubLogin:user.login,branch:data.default_branch};
}
export function authorizeLaunch({manifest,evidence,proof,admin,wallet,now=Date.now()}){
 const terms=manifest.terms,digest=termsDigest(terms);
 if(manifest.provider!=="github"||proof.state!=="REPO_WRITE_PROOF"||evidence.state!=="SOURCE_VERIFIED"||proof.wallet!==wallet||proof.expiresAt<=now||
 [proof.repositoryId,evidence.repositoryId,admin.repositoryId].some(id=>id!==manifest.repositoryId)||
 proof.repository!==manifest.repository||admin.repository!==manifest.repository||
 proof.sourceCommit!==manifest.commit||evidence.commit!==manifest.commit||proof.termsHash!==digest)throw Error("Launch identity, source or rights mismatch");
 if(terms.allocations.length!==1||terms.allocations[0].bps!==10000)throw Error("Devnet rehearsal only supports one wallet allocation");
 const raw=(BigInt(terms.wholeSupply)*10n**BigInt(terms.decimals)).toString();
 const intent={network:"devnet",repository:manifest.repository,repositoryId:manifest.repositoryId,sourceCommit:manifest.commit,proofCommit:proof.proofCommit,proofHash:proof.proofHash,manifestHash:evidence.manifestHash,termsHash:digest,wallet,githubUserId:admin.githubUserId,rawSupply:raw,decimals:terms.decimals,expiresAt:proof.expiresAt};
 return {...intent,intentHash:hash(["VENTURES_LAUNCH_V2",intent]),publicIssuance:false};
}
export async function prepareLaunch(manifest,wallet,token,fetcher=fetch){
 const admin=await verifyAdmin(manifest.repository,token,fetcher);
 const proof=await inspectClaim(manifest.repository,fetcher);
 const evidence=await verifyGithubRelease(manifest,fetcher);
 const latest=await inspectClaim(manifest.repository,fetcher);
 if(latest.proofHash!==proof.proofHash||latest.proofCommit!==proof.proofCommit)throw Error("Claim changed during verification");
 const renewed=await verifyAdmin(manifest.repository,token,fetcher);
 if(renewed.githubUserId!==admin.githubUserId||renewed.repositoryId!==admin.repositoryId)throw Error("Admin identity changed");
 return authorizeLaunch({manifest,evidence,proof:latest,admin:renewed,wallet});
}
