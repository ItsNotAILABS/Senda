// Only for an explicitly authorized devnet rehearsal. No mainnet write path.
import { readFile, open, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { MINT_SIZE, getMint, getAccount } from "@solana/spl-token";
import bs58 from "bs58";
import { SENDA_POLICY } from "../src/lib/senda-tokenomics.mjs";

import {buildSendaMintTransaction} from "../src/lib/senda-issuance.mjs";

const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const [recipientText, journal, approval] = process.argv.slice(2);
if (!recipientText || !journal || approval !== "REHEARSE-SENDA-DEVNET" || !process.env.SENDA_DEVNET_KEYPAIR)
  throw Error("Usage: SENDA_DEVNET_KEYPAIR=/secure/devnet.json node scripts/issue-senda-devnet.mjs WALLET NEW_JOURNAL REHEARSE-SENDA-DEVNET");
const connection = new Connection("https://api.devnet.solana.com", "finalized");
if(await connection.getGenesisHash()!==DEVNET_GENESIS) throw Error("Not devnet");
const recipient=new PublicKey(recipientText);
if(!PublicKey.isOnCurve(recipient.toBytes())) throw Error("Rehearsal recipient must be ordinary wallet");
const payer=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(process.env.SENDA_DEVNET_KEYPAIR,"utf8"))));
const mint=Keypair.generate();
const latest=await connection.getLatestBlockhash("finalized");
const {transaction:tx,ata,supply}=buildSendaMintTransaction({
  payer:payer.publicKey,mint:mint.publicKey,recipient,...latest,rentLamports:await connection.getMinimumBalanceForRentExemption(MINT_SIZE)
});
tx.sign(payer,mint);
const simulation=await connection.simulateTransaction(tx);
if(simulation.value.err) throw Error("Simulation failed: "+JSON.stringify(simulation.value.err));
const signature=bs58.encode(tx.signature);
const receipt={schema:"senda.issuance.v1", status:"SUBMISSION_PENDING",network:"devnet",genesis:DEVNET_GENESIS,
  policyHash:createHash("sha256").update(JSON.stringify(SENDA_POLICY)).digest("hex"),
  supplyAtoms:String(supply),decimals:SENDA_POLICY.decimals,mint:mint.publicKey.toBase58(),recipient:recipient.toBase58(),
  tokenAccount:ata.toBase58(),signature,lastValidBlockHeight:latest.lastValidBlockHeight,blockhash:latest.blockhash,
  distribution:"SINGLE_REHEARSAL_WALLET_NOT_VESTING",metadata:"UNPUBLISHED",
  explorer:"https://explorer.solana.com/tx/"+signature+"?cluster=devnet"};
// Atomic exclusive intent journal + fsync before broadcast. Never use a new journal to retry uncertainty.
const file=await open(journal,"wx",0o600);
try {await file.writeFile(JSON.stringify(receipt,null,2)+"\n");await file.sync();} finally {await file.close();}
const sent=await connection.sendRawTransaction(tx.serialize(),{skipPreflight:false,maxRetries:3});
if(sent!==signature) throw Error("Signature mismatch; reconcile existing journal");
const result=await connection.confirmTransaction({...latest,signature},"finalized");
if(result.value.err) throw Error("Rehearsal failed; reconcile journal");
const [m,a,s]=await Promise.all([getMint(connection,mint.publicKey,"finalized"),getAccount(connection,ata,"finalized"),
  connection.getSignatureStatuses([signature],{searchTransactionHistory:true})]);
if(m.supply!==supply||m.decimals!==SENDA_POLICY.decimals||!m.isInitialized||m.mintAuthority!==null||m.freezeAuthority!==null||
  a.amount!==supply||!a.owner.equals(recipient)||!a.mint.equals(mint.publicKey)||
  s.value[0]?.confirmationStatus!=="finalized"||s.value[0]?.err!==null) throw Error("Mint state mismatch; reconcile journal");
const final={...receipt,status:"DEVNET",slot:s.value[0].slot};
await writeFile(journal+".finalized.json",JSON.stringify(final,null,2)+"\n",{flag:"wx",mode:0o600});
console.log(JSON.stringify(final,null,2));
