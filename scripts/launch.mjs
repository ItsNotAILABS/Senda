import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {Connection,Keypair,PublicKey,SystemProgram,Transaction,TransactionInstruction} from "@solana/web3.js";
import {TOKEN_PROGRAM_ID,MINT_SIZE,ACCOUNT_SIZE,AuthorityType,createInitializeMint2Instruction,createAssociatedTokenAccountInstruction,getAssociatedTokenAddressSync,createMintToCheckedInstruction,createSetAuthorityInstruction,getMint} from "@solana/spl-token";
import bs58 from "bs58";
import {prepareLaunch} from "../src/lib/launch-policy.mjs";
import {requireDevnet} from "../src/lib/senda-ventures-core.mjs";
const [mode,manifestPath,receiptDir,approval]=process.argv.slice(2);
if(!["prepare","submit","reconcile"].includes(mode)||!manifestPath||!receiptDir)throw Error("Usage: node scripts/launch.mjs prepare|submit|reconcile MANIFEST RECEIPT_DIRECTORY [DEVNET ONLY]");
const manifest=JSON.parse(await readFile(manifestPath,"utf8"));
if(typeof manifest.repositoryId!=="string"||!/^[1-9][0-9]{0,19}$/.test(manifest.repositoryId))throw Error("Invalid repo ID");
const dir=resolve(receiptDir),journal=join(dir,"github-"+manifest.repositoryId+".json");
const output=x=>console.log(JSON.stringify(x,null,2));
const c=new Connection("https://api.devnet.solana.com","finalized");
if(mode==="reconcile"){
 const j=JSON.parse(await readFile(journal,"utf8"));requireDevnet(await c.getGenesisHash());
 if(j.network!=="devnet"||j.repositoryId!==manifest.repositoryId)throw Error("Receipt identity mismatch");
 const status=(await c.getSignatureStatuses([j.signature],{searchTransactionHistory:true})).value[0];
 if(!status||(!status.err&&status.confirmationStatus!=="finalized")){output({...j,state:status?"PENDING":"UNKNOWN"});process.exit(0)}
 if(status.err){output({...j,state:"FAILED",error:status.err});process.exit(1)}
 const tx=await c.getTransaction(j.signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
 const mint=await getMint(c,new PublicKey(j.mint),"finalized");
 const credit=tx?.meta?.postTokenBalances?.find(b=>b.mint===j.mint&&b.owner===j.wallet&&b.uiTokenAmount.amount===j.rawSupply&&b.uiTokenAmount.decimals===j.decimals);
 if(!credit||tx.meta.err||mint.mintAuthority!==null||mint.freezeAuthority!==null||mint.decimals!==j.decimals||mint.supply>BigInt(j.rawSupply))throw Error("Finalized receipt state mismatch");
 const result={...j,state:"DEVNET",slot:status.slot};
 try{await writeFile(journal+".finalized",JSON.stringify(result,null,2),{flag:"wx",mode:0o600})}catch(e){if(e.code!=="EEXIST")throw e}
 output(result);process.exit(0)
}
 if(!process.env.VENTURES_DEVNET_KEYPAIR||!process.env.VENTURES_GITHUB_TOKEN)throw Error("Configure local devnet signer path and scoped GitHub user token");
 const signer=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(process.env.VENTURES_DEVNET_KEYPAIR,"utf8"))));
 const intent=await prepareLaunch(manifest,signer.publicKey.toBase58(),process.env.VENTURES_GITHUB_TOKEN);
 if(mode==="prepare"){output({...intent,state:"VERIFIED_NOT_ISSUED"});process.exit(0)}
 if(approval!=="DEVNET ONLY")throw Error("Explicit DEVNET ONLY approval required");
 requireDevnet(await c.getGenesisHash());
 const mint=Keypair.generate(),owner=signer.publicKey,ata=getAssociatedTokenAddressSync(mint.publicKey,owner),supply=BigInt(intent.rawSupply);
 const latest=await c.getLatestBlockhash("finalized"),rent=await c.getMinimumBalanceForRentExemption(MINT_SIZE),ar=await c.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
 const tx=new Transaction({feePayer:owner,blockhash:latest.blockhash,lastValidBlockHeight:latest.lastValidBlockHeight}).add(
 SystemProgram.createAccount({fromPubkey:owner,newAccountPubkey:mint.publicKey,space:MINT_SIZE,lamports:rent,programId:TOKEN_PROGRAM_ID}),
 createInitializeMint2Instruction(mint.publicKey,intent.decimals,owner,null),
 createAssociatedTokenAccountInstruction(owner,ata,owner,mint.publicKey),
 createMintToCheckedInstruction(mint.publicKey,ata,owner,supply,intent.decimals),
 createSetAuthorityInstruction(mint.publicKey,owner,AuthorityType.MintTokens,null),
 new TransactionInstruction({programId:new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),keys:[],data:Buffer.from("ventures-devnet:"+intent.intentHash)}));
 const fee=(await c.getFeeForMessage(tx.compileMessage(),"finalized")).value;
 if(fee===null||await c.getBalance(owner,"finalized")<rent+ar+fee)throw Error("Insufficient devnet SOL");
 tx.sign(signer,mint);
 const sim=await c.simulateTransaction(tx);
 if(sim.value.err)throw Error("Simulation failed");
 if(intent.expiresAt<=Date.now())throw Error("Claim expired before submission");
 const signature=bs58.encode(tx.signature);
 const j={...intent,state:"SUBMISSION_PENDING",mint:mint.publicKey.toBase58(),signature,lastValidBlockHeight:latest.lastValidBlockHeight,explorer:"https://explorer.solana.com/tx/"+signature+"?cluster=devnet"};
 await mkdir(dir,{recursive:true,mode:0o700});
 await writeFile(journal,JSON.stringify(j,null,2),{flag:"wx",mode:0o600});
 const sent=await c.sendRawTransaction(tx.serialize(),{skipPreflight:false,maxRetries:2});
 if(sent!==signature)throw Error("Submission mismatch; reconcile journal");
 output(j);
