// Local devnet-only tool; never upload a keypair or private repository contents.
import {readFile,writeFile} from "node:fs/promises";
import {randomBytes,createPrivateKey,sign} from "node:crypto";
import {Keypair} from "@solana/web3.js";
import {canonicalClaim} from "../src/lib/senda-venture-claim.mjs";
import {termsDigest} from "../src/lib/senda-venture-rights.mjs";
import {discoverRepository} from "../src/lib/senda-ventures-discovery.mjs";

const [repository,termsFile,output,approval]=process.argv.slice(2);
if(!repository||!termsFile||!output||approval!=="DEVNET ONLY"||!process.env.SENDA_DEVNET_KEYPAIR)
 throw Error("Usage: set SENDA_DEVNET_KEYPAIR to a dedicated local test keypair; node scripts/prepare-venture-claim.mjs owner/repo terms.json NEW_OUTPUT 'DEVNET ONLY'");
const snapshot=await discoverRepository(repository);
const terms=JSON.parse(await readFile(termsFile,"utf8"));
const pair=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(process.env.SENDA_DEVNET_KEYPAIR,"utf8"))));
const issuedAt=Date.now();
const claim={version:1,network:"devnet",provider:"github",repositoryId:snapshot.repositoryId,repository:snapshot.repository,branch:snapshot.defaultBranch,sourceCommit:snapshot.commit,wallet:pair.publicKey.toBase58(),termsHash:termsDigest(terms),nonce:randomBytes(16).toString("hex"),issuedAt,expiresAt:issuedAt+3600000};
const key=createPrivateKey({key:Buffer.concat([Buffer.from("302e020100300506032b657004220420","hex"),Buffer.from(pair.secretKey.subarray(0,32))]),format:"der",type:"pkcs8"});
claim.signature=sign(null,Buffer.from(canonicalClaim(claim)),key).toString("hex");
await writeFile(output,JSON.stringify(claim,null,2)+"\n",{flag:"wx",mode:0o600});
console.log("Claim prepared. Commit only the signed public claim at .senda/venture.json on the default branch, directly atop "+snapshot.commit+". Never commit the keypair.");
