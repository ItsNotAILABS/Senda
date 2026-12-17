// Standard SPL instructions only. Construction is side-effect-free and never broadcasts.
import { PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, MINT_SIZE, AuthorityType, createInitializeMint2Instruction,
  createAssociatedTokenAccountInstruction, getAssociatedTokenAddressSync,
  createMintToCheckedInstruction, createSetAuthorityInstruction } from "@solana/spl-token";
import { SENDA_POLICY, validatePolicy } from "./senda-tokenomics.mjs";

export function buildSendaMintTransaction({payer,mint,recipient,blockhash,lastValidBlockHeight,rentLamports}) {
  for(const key of [payer,mint,recipient])if(!(key instanceof PublicKey)||!PublicKey.isOnCurve(key.toBytes()))throw Error("Expected ordinary Solana public key");
  if(payer.equals(mint)||recipient.equals(mint))throw Error("Mint must be a new independent key");
  if(!Number.isSafeInteger(rentLamports)||rentLamports<1||!Number.isSafeInteger(lastValidBlockHeight)||lastValidBlockHeight<1)
    throw Error("Invalid network transaction parameters");
  new PublicKey(blockhash);
  const {supply}=validatePolicy(SENDA_POLICY);
  const ata=getAssociatedTokenAddressSync(mint,recipient);
  const transaction=new Transaction({feePayer:payer,blockhash,lastValidBlockHeight}).add(
    SystemProgram.createAccount({fromPubkey:payer,newAccountPubkey:mint,space:MINT_SIZE,lamports:rentLamports,programId:TOKEN_PROGRAM_ID}),
    createInitializeMint2Instruction(mint,SENDA_POLICY.decimals,payer,null),
    createAssociatedTokenAccountInstruction(payer,ata,recipient,mint),
    createMintToCheckedInstruction(mint,ata,payer,supply,SENDA_POLICY.decimals),
    createSetAuthorityInstruction(mint,payer,AuthorityType.MintTokens,null)
  );
  return {transaction,ata,supply};
}
