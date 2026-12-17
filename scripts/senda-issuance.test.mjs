import {test} from "node:test";
import assert from "node:assert/strict";
import {Keypair,SystemInstruction} from "@solana/web3.js";
import { AuthorityType, TOKEN_PROGRAM_ID, decodeInitializeMint2Instruction, decodeMintToCheckedInstruction,
  decodeSetAuthorityInstruction, getAssociatedTokenAddressSync } from "@solana/spl-token";
import {buildSendaMintTransaction} from "../src/lib/senda-issuance.mjs";
const k=()=>Keypair.generate();
test("SENDA issuance constructs actual SPL instruction sequence and signatures; no network",()=>{
 const payer=k(), mint=k(), recipient=k();
 const {transaction,ata,supply}=buildSendaMintTransaction({payer:payer.publicKey,mint:mint.publicKey,recipient:recipient.publicKey,
   blockhash:k().publicKey.toBase58(),lastValidBlockHeight:100,rentLamports:1461600});
 assert.equal(transaction.instructions.length,5);
 const [create,init,assoc,issue,revoke]=transaction.instructions;
 const account=SystemInstruction.decodeCreateAccount(create);
 assert.ok(account.programId.equals(TOKEN_PROGRAM_ID));
 assert.ok(account.newAccountPubkey.equals(mint.publicKey));
 const mintInit=decodeInitializeMint2Instruction(init);
 assert.equal(mintInit.data.decimals,6);
 assert.equal(mintInit.data.freezeAuthority,null);
 assert.ok(mintInit.data.mintAuthority.equals(payer.publicKey));
 assert.ok(ata.equals(getAssociatedTokenAddressSync(mint.publicKey,recipient.publicKey)));
 const issuance=decodeMintToCheckedInstruction(issue);
 assert.equal(issuance.data.amount,supply);
 assert.equal(supply,100000000000000n);
 assert.equal(issuance.data.decimals,6);
 assert.ok(issuance.keys.destination.pubkey.equals(ata));
 const authority=decodeSetAuthorityInstruction(revoke);
 assert.equal(authority.data.authorityType,AuthorityType.MintTokens);
 assert.equal(authority.data.newAuthority,null);
 transaction.sign(payer,mint);
 assert.equal(transaction.verifySignatures(),true);
 assert.ok(transaction.serialize().length<=1232);
});
test("reject same mint/recipient and invalid rent",()=>{
 const payer=k().publicKey,mint=k().publicKey;
 assert.throws(()=>buildSendaMintTransaction({payer,mint,recipient:mint,blockhash:k().publicKey.toBase58(),lastValidBlockHeight:100,rentLamports:1}));
 assert.throws(()=>buildSendaMintTransaction({payer,mint,recipient:k().publicKey,blockhash:k().publicKey.toBase58(),lastValidBlockHeight:100,rentLamports:-1}));
});
