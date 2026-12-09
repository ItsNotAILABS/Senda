// Operator-only rehearsal. Never expose this as a public API or agent tool.
import { readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, MINT_SIZE, AuthorityType, createInitializeMint2Instruction,
  createAssociatedTokenAccountInstruction, getAssociatedTokenAddressSync,
  createMintToInstruction, createSetAuthorityInstruction, getMint, getAccount } from "@solana/spl-token";
import { requireDevnet, testSupply, validateMint, DECIMALS } from "../src/lib/senda-ventures-core.mjs";

const [recipientText, wholeTokens, receiptPath, approval] = process.argv.slice(2);
if (!recipientText || !wholeTokens || !receiptPath || approval !== "REHEARSE-DEVNET")
  throw new Error("Usage: node scripts/launch-senda-devnet.mjs RECIPIENT WHOLE_TEST_TOKENS NEW_RECEIPT_PATH REHEARSE-DEVNET");
const supply = testSupply(wholeTokens);
const recipient = new PublicKey(recipientText);
if (!PublicKey.isOnCurve(recipient.toBytes())) throw new Error("Use an ordinary wallet address");
const connection = new Connection("https://api.devnet.solana.com", "finalized");
requireDevnet(await connection.getGenesisHash());
const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(await readFile(
  process.env.SENDA_DEVNET_KEYPAIR || join(homedir(), ".config", "solana", "id.json"), "utf8"))));
const mint = Keypair.generate();
const ata = getAssociatedTokenAddressSync(mint.publicKey, recipient);
const rent = await connection.getMinimumBalanceForRentExemption(MINT_SIZE);
const latest = await connection.getLatestBlockhash("finalized");
const tx = new Transaction({feePayer: payer.publicKey, blockhash: latest.blockhash,
  lastValidBlockHeight: latest.lastValidBlockHeight}).add(
  SystemProgram.createAccount({fromPubkey:payer.publicKey, newAccountPubkey:mint.publicKey,
    space:MINT_SIZE, lamports:rent, programId:TOKEN_PROGRAM_ID}),
  createInitializeMint2Instruction(mint.publicKey, DECIMALS, payer.publicKey, null),
  createAssociatedTokenAccountInstruction(payer.publicKey, ata, recipient, mint.publicKey),
  createMintToInstruction(mint.publicKey, ata, payer.publicKey, supply),
  createSetAuthorityInstruction(mint.publicKey, payer.publicKey, AuthorityType.MintTokens, null)
);
tx.sign(payer, mint);
const simulation = await connection.simulateTransaction(tx);
if (simulation.value.err) throw new Error("Simulation failed: " + JSON.stringify(simulation.value.err));
const bs58 = (await import("bs58")).default;
const signature = bs58.encode(tx.signature);
const receipt = {network:"devnet", status:"SUBMISSION_PENDING", mint:mint.publicKey.toBase58(),
  recipient:recipient.toBase58(), tokenAccount:ata.toBase58(), supply:supply.toString(),
  decimals:DECIMALS, signature, lastValidBlockHeight:latest.lastValidBlockHeight,
  explorer:"https://explorer.solana.com/tx/"+signature+"?cluster=devnet"};
// Exclusive journal creation prevents accidentally rerunning the same launch intent.
// If submission is uncertain, inspect this signature before starting another launch.
await writeFile(receiptPath, JSON.stringify(receipt,null,2)+"\n",{flag:"wx",mode:0o600});
const sent = await connection.sendRawTransaction(tx.serialize(), {skipPreflight:false,maxRetries:3});
if (sent !== signature) throw new Error("Signature mismatch; reconcile journal");
const confirmation = await connection.confirmTransaction({...latest,signature},"finalized");
if (confirmation.value.err) throw new Error("Transaction failed; inspect journal");
validateMint(await getMint(connection,mint.publicKey,"finalized"),supply);
const account = await getAccount(connection,ata,"finalized");
if (!account.owner.equals(recipient) || !account.mint.equals(mint.publicKey) || account.amount !== supply)
  throw new Error("Recipient state mismatch; reconcile journal");
const finalized = {...receipt,status:"DEVNET",slot:confirmation.context.slot};
await writeFile(receiptPath+".finalized.json",JSON.stringify(finalized,null,2)+"\n",{flag:"wx",mode:0o600});
console.log(JSON.stringify(finalized,null,2));
