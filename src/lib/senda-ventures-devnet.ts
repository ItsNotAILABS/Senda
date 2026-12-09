import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, MINT_SIZE, ACCOUNT_SIZE, AuthorityType, createInitializeMint2Instruction,
  createAssociatedTokenAccountInstruction, getAssociatedTokenAddressSync, createMintToCheckedInstruction,
  createSetAuthorityInstruction, getMint } from "@solana/spl-token";
import bs58 from "bs58";
import { phantomProvider } from "./phantom";
import { requireDevnet, testSupply, DECIMALS } from "./senda-ventures-core.mjs";

const endpoint="https://api.devnet.solana.com";
const journalKey="senda.ventures.devnet.pending.v1";
export type MintJournal={network:"devnet";mint:string;owner:string;signature:string;supply:string;createdAt:string};
export function readVentureJournal():MintJournal|null {
 const raw=localStorage.getItem(journalKey); if(!raw)return null;
 const j=JSON.parse(raw) as MintJournal;
 if(j.network!=="devnet"||!j.mint||!j.owner||!j.signature||!/^\d+$/.test(j.supply))throw Error("Invalid local journal; inspect before continuing");
 return j;
}
export async function inspectDevnetMint(address:string) {
 const c=new Connection(endpoint,"finalized"); requireDevnet(await c.getGenesisHash());
 const mint=await getMint(c,new PublicKey(address),"finalized",TOKEN_PROGRAM_ID);
 return {mint:mint.address.toBase58(), supply:mint.supply.toString(),decimals:mint.decimals,
  mintAuthority:mint.mintAuthority?.toBase58()??null,freezeAuthority:mint.freezeAuthority?.toBase58()??null};
}
export async function reconcileVenture(j:MintJournal) {
 const c=new Connection(endpoint,"finalized");requireDevnet(await c.getGenesisHash());
 const status=(await c.getSignatureStatuses([j.signature],{searchTransactionHistory:true})).value[0];
 if(!status)return {state:"UNKNOWN" as const};
 if(status.err)return {state:"FAILED" as const};
 if(status.confirmationStatus!=="finalized")return {state:"PENDING" as const};
 const tx=await c.getTransaction(j.signature,{commitment:"finalized",maxSupportedTransactionVersion:0});
 if(!tx||!tx.meta||tx.meta.err)return {state:"UNKNOWN" as const};
 if(tx.version!=="legacy")throw Error("Unexpected transaction version");
 const keys=tx.transaction.message.getAccountKeys();
 const mint=new PublicKey(j.mint), owner=new PublicKey(j.owner);
 if(!keys.get(0)?.equals(owner)||!Array.from({length:keys.length},(_,i)=>keys.get(i)).some(k=>k?.equals(mint)))throw Error("Receipt does not match mint and signer");
 const ata=getAssociatedTokenAddressSync(mint,owner);
 const balances=tx.meta.postTokenBalances??[];
 const credited=balances.find(b=>b.mint===j.mint&&keys.get(b.accountIndex)?.equals(ata)&&b.owner===j.owner);
 if(!credited||credited.uiTokenAmount.amount!==j.supply||credited.uiTokenAmount.decimals!==DECIMALS)throw Error("Finalized issuance credit not established");
 const state=await inspectDevnetMint(j.mint);
 if(state.mintAuthority!==null||state.freezeAuthority!==null||state.decimals!==DECIMALS||BigInt(state.supply)>BigInt(j.supply))throw Error("Unexpected mint state");
 return {state:"DEVNET" as const,slot:status.slot,...state};
}
export async function launchVentureTest(whole:string, expectedOwner:string, consent:string) {
 if(consent!=="DEVNET ONLY")throw Error("Explicit devnet consent required");
 if(!navigator.locks)throw Error("Browser lacks cross-tab lock; use operator CLI");
 return navigator.locks.request(journalKey,async()=>{
  if(readVentureJournal())throw Error("An existing mint intent must be reconciled before another rehearsal");
  const supply=testSupply(whole);
  const c=new Connection(endpoint,"finalized");requireDevnet(await c.getGenesisHash());
  const p=phantomProvider();
  if(!p?.signTransaction||!p.publicKey)throw Error("Connect a dedicated devnet wallet first");
  const owner=new PublicKey(expectedOwner);
  if(p.publicKey.toString()!==owner.toBase58())throw Error("Wallet changed");
  const mint=Keypair.generate(), ata=getAssociatedTokenAddressSync(mint.publicKey,owner);
  const rent=await c.getMinimumBalanceForRentExemption(MINT_SIZE);
  const accountRent=await c.getMinimumBalanceForRentExemption(ACCOUNT_SIZE);
  const latest=await c.getLatestBlockhash("finalized");
  const tx=new Transaction({feePayer:owner,blockhash:latest.blockhash,lastValidBlockHeight:latest.lastValidBlockHeight}).add(
    SystemProgram.createAccount({fromPubkey:owner,newAccountPubkey:mint.publicKey,space:MINT_SIZE,lamports:rent,programId:TOKEN_PROGRAM_ID}),
    createInitializeMint2Instruction(mint.publicKey,DECIMALS,owner,null),
    createAssociatedTokenAccountInstruction(owner,ata,owner,mint.publicKey),
    createMintToCheckedInstruction(mint.publicKey,ata,owner,supply,DECIMALS),
    createSetAuthorityInstruction(mint.publicKey,owner,AuthorityType.MintTokens,null));
  const fee=(await c.getFeeForMessage(tx.compileMessage(),"finalized")).value;
  if(fee===null||await c.getBalance(owner,"finalized")<rent+accountRent+fee)throw Error("Insufficient devnet SOL for rent and fee");
  tx.partialSign(mint);
  const expected=bs58.encode(tx.serializeMessage());
  const signed=await p.signTransaction(tx);
  const raw=signed.serialize();
  if(p.publicKey?.toString()!==expectedOwner)throw Error("Wallet changed during approval");
  const parsed=Transaction.from(raw);
  if(bs58.encode(parsed.serializeMessage())!==expected||!parsed.verifySignatures()||!parsed.signature)throw Error("Wallet returned a different or invalid transaction");
  const signature=bs58.encode(parsed.signature);
  const j:MintJournal={network:"devnet",mint:mint.publicKey.toBase58(),owner:owner.toBase58(),signature,supply:supply.toString(),createdAt:new Date().toISOString()};
  localStorage.setItem(journalKey,JSON.stringify(j));
  const sent=await c.sendRawTransaction(raw,{skipPreflight:false,maxRetries:2});
  if(sent!==signature)throw Error("Submission mismatch; reconcile saved journal");
  return j;
 });
}
