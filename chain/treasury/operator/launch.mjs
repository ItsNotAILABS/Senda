// Operator-only: real SPL/Metaplex instructions. No private key loading or submission.
import {createHash} from 'node:crypto';
import {PublicKey,SystemProgram,Transaction,TransactionInstruction,SYSVAR_RENT_PUBKEY} from '@solana/web3.js';
import {TOKEN_PROGRAM_ID,MINT_SIZE,MULTISIG_SIZE,AuthorityType,createInitializeMint2Instruction,createInitializeMultisigInstruction,createAssociatedTokenAccountIdempotentInstruction,getAssociatedTokenAddressSync,createMintToCheckedInstruction,createSetAuthorityInstruction,createTransferCheckedInstruction,unpackMint,unpackAccount,unpackMultisig} from '@solana/spl-token';
import {createCreateMetadataAccountV3Instruction,Metadata} from '@metaplex-foundation/mpl-token-metadata';
import {SENDA_POLICY,validatePolicy,unlockSchedule} from '../../../src/lib/senda-tokenomics.mjs';
export const NETWORKS=Object.freeze({devnet:'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',mainnet:'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp'});
export const MONTH_SECONDS=2592000;
const SUPPLY=validatePolicy(SENDA_POLICY).supply;
const LOADER=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111'), META=new PublicKey('metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s');
const hash=b=>createHash('sha256').update(b).digest('hex');
const require=(v,msg)=>{if(!v)throw Error(msg)};
const key=x=>new PublicKey(x), unique=ps=>new Set(ps.map(p=>p.toBase58())).size===ps.length, ordinary=p=>PublicKey.isOnCurve(p.toBytes())&&!p.equals(PublicKey.default), meta=(pubkey,isSigner=false,isWritable=false)=>({pubkey,isSigner,isWritable}), ata=(mint,owner)=>getAssociatedTokenAddressSync(mint,owner,true);
export function manifest(raw){
 const {network,programDataSha256,genesisUnix,treasuryThreshold,metadataUri}=raw;
 require(Object.hasOwn(NETWORKS,network)&&/^[a-f0-9]{64}$/.test(programDataSha256),'Invalid network or approved program hash');
 require(Number.isSafeInteger(genesisUnix)&&genesisUnix>0,'Invalid genesis timestamp');
 require(typeof metadataUri==='string'&&/^https:\/\//.test(metadataUri)&&Buffer.byteLength(metadataUri)<=200,'Invalid metadata URI');
 const [payer,mint,program]=[raw.payer,raw.mint,raw.programId].map(key), beneficiaries=SENDA_POLICY.allocations.map(a=>key(raw.beneficiaries[a.id])), signers=raw.treasurySigners.map(key);
 const state=PublicKey.findProgramAddressSync([Buffer.from('senda-vesting-v1'),mint.toBuffer()],program)[0], escrow=ata(mint,state), metadata=PublicKey.findProgramAddressSync([Buffer.from('metadata'),META.toBuffer(),mint.toBuffer()],META)[0];
 require(ordinary(payer)&&ordinary(mint)&&ordinary(program)&&beneficiaries.every(ordinary)&&unique([mint,program,state,escrow,...beneficiaries])&&!payer.equals(mint),'Invalid or conflicting accounts');
 require(Number.isInteger(treasuryThreshold)&&treasuryThreshold>=2&&treasuryThreshold<=signers.length&&signers.length<=11&&unique(signers)&&signers.every(ordinary),'Invalid multisig quorum');
 return {network,programDataSha256,genesisUnix,treasuryThreshold,metadataUri,payer,mint,program,beneficiaries,signers,state,escrow,treasury:beneficiaries[1],metadata};
}
function tx(m,block){require(Number.isSafeInteger(block.lastValidBlockHeight)&&block.lastValidBlockHeight>0,'Invalid expiry');key(block.blockhash);return new Transaction({feePayer:m.payer,...block});}
function rent(n){require(Number.isSafeInteger(n)&&n>0,'Invalid rent');return n;}
export function buildTreasury(m,block,lamports){return tx(m,block).add(SystemProgram.createAccount({fromPubkey:m.payer,newAccountPubkey:m.treasury,space:MULTISIG_SIZE,lamports:rent(lamports),programId:TOKEN_PROGRAM_ID}),createInitializeMultisigInstruction(m.treasury,m.signers,m.treasuryThreshold));}
export function buildLaunch(m,block,lamports){
 const genesis=Buffer.alloc(9);genesis.writeBigInt64LE(BigInt(m.genesisUnix),1);
 const transaction=tx(m,block).add(SystemProgram.createAccount({fromPubkey:m.payer,newAccountPubkey:m.mint,space:MINT_SIZE,lamports:rent(lamports),programId:TOKEN_PROGRAM_ID}),createInitializeMint2Instruction(m.mint,6,m.payer,null),createAssociatedTokenAccountIdempotentInstruction(m.payer,m.escrow,m.state,m.mint),
 createCreateMetadataAccountV3Instruction({metadata:m.metadata,mint:m.mint,mintAuthority:m.payer,payer:m.payer,updateAuthority:m.payer,rent:SYSVAR_RENT_PUBKEY},{createMetadataAccountArgsV3:{data:{name:'SENDA',symbol:'SENDA',uri:m.metadataUri,sellerFeeBasisPoints:0,creators:null,collection:null,uses:null},isMutable:false,collectionDetails:null}}),
 createMintToCheckedInstruction(m.mint,m.escrow,m.payer,SUPPLY,6),createSetAuthorityInstruction(m.mint,m.payer,AuthorityType.MintTokens,null),new TransactionInstruction({programId:m.program,keys:[meta(m.payer,true,true),meta(m.state,false,true),meta(m.mint),meta(m.escrow),meta(SystemProgram.programId),...m.beneficiaries.map(x=>meta(x))],data:genesis}));
 require(transaction.serialize({requireAllSignatures:false,verifySignatures:false}).length<=1232,'Atomic transaction too large');return transaction;
}
export function buildClaim(m,block,index){require(Number.isInteger(index)&&index>=0&&index<5,'Invalid allocation');const beneficiary=m.beneficiaries[index],dest=ata(m.mint,beneficiary);return tx(m,block).add(createAssociatedTokenAccountIdempotentInstruction(m.payer,dest,beneficiary,m.mint),new TransactionInstruction({programId:m.program,keys:[meta(m.state,false,true),meta(m.mint),meta(m.escrow,false,true),meta(dest,false,true),meta(TOKEN_PROGRAM_ID)],data:Buffer.of(1,index)}));}
export function buildSpend(m,block,{recipient,amountAtoms,approvers}){
 const dest=key(recipient),signers=approvers.map(key);require(ordinary(dest)&&!dest.equals(m.treasury),'Invalid recipient');require(typeof amountAtoms==='string'&&/^[1-9][0-9]{0,19}$/.test(amountAtoms)&&BigInt(amountAtoms)<=SUPPLY,'Invalid amount');require(unique(signers)&&signers.length>=m.treasuryThreshold&&signers.every(s=>m.signers.some(a=>a.equals(s))),'Missing approved quorum');const d=ata(m.mint,dest);return tx(m,block).add(createAssociatedTokenAccountIdempotentInstruction(m.payer,d,dest,m.mint),createTransferCheckedInstruction(ata(m.mint,m.treasury),m.mint,d,m.treasury,BigInt(amountAtoms),6,signers));
}
export function verifyTreasury(info,m){const s=unpackMultisig(m.treasury,info);require(s.isInitialized&&s.m===m.treasuryThreshold&&s.n===m.signers.length&&m.signers.every((p,i)=>p.equals(s['signer'+(i+1)])),'Treasury quorum mismatch');return s;}
export function verifyProgram(p,d,m){require(p?.executable&&p.owner.equals(LOADER)&&p.data.length===36&&p.data.readUInt32LE(0)===2,'Program missing or invalid');require(d&&d.owner.equals(LOADER)&&d.data.length>45&&d.data.readUInt32LE(0)===3&&d.data[12]===0,'Program not immutable');require(hash(d.data.subarray(45))===m.programDataSha256,'Unapproved program bytes');}
export async function checkProgram(c,m){require(await c.getGenesisHash()===NETWORKS[m.network],'RPC cluster mismatch');const p=await c.getAccountInfo(m.program,'finalized');require(p?.data.length===36,'Program not deployed');const d=await c.getAccountInfo(key(p.data.subarray(4,36)),'finalized');verifyProgram(p,d,m);}
export function verifyState({campaign,mint,escrow,treasury,metadata,now},m){
 require(campaign&&campaign.owner.equals(m.program)&&campaign.data.length===248&&campaign.data.subarray(0,8).toString()==='SENDAV01'&&key(campaign.data.subarray(8,40)).equals(m.mint)&&campaign.data.readBigInt64LE(40)===BigInt(m.genesisUnix),'Invalid campaign');
 const mi=unpackMint(m.mint,mint),e=unpackAccount(m.escrow,escrow);verifyTreasury(treasury,m);
 require(mi.isInitialized&&mi.decimals===6&&mi.supply<=SUPPLY&&!mi.mintAuthority&&!mi.freezeAuthority,'Invalid mint or authority');require(e.isInitialized&&!e.isFrozen&&!e.delegate&&!e.closeAuthority&&!e.isNative&&e.owner.equals(m.state)&&e.mint.equals(m.mint),'Invalid escrow');
 require(metadata&&metadata.owner.equals(META)&&metadata.data[0]===4&&key(metadata.data.subarray(33,65)).equals(m.mint),'Invalid metadata account');const[md]=Metadata.deserialize(metadata.data);const clean=s=>s.replace(/\0+$/,'');require(clean(md.data.name)==='SENDA'&&clean(md.data.symbol)==='SENDA'&&clean(md.data.uri)===m.metadataUri&&md.data.sellerFeeBasisPoints===0&&md.data.creators===null&&!md.isMutable,'Metadata mismatch');
 const schedule=now<m.genesisUnix?null:unlockSchedule(SENDA_POLICY,Math.min(1200,Math.floor((now-m.genesisUnix)/MONTH_SECONDS)));let outstanding=SUPPLY;
 const allocations=validatePolicy(SENDA_POLICY).rows.map((a,i)=>{require(m.beneficiaries[i].equals(key(campaign.data.subarray(48+i*32,80+i*32))),'Beneficiary mismatch');const released=campaign.data.readBigUInt64LE(208+i*8),due=schedule?BigInt(schedule.allocations[i].unlockedAtoms):0n;require(released<=due,'Over-release');outstanding-=released;return{id:a.id,beneficiary:m.beneficiaries[i].toBase58(),totalAtoms:String(a.amount),releasedAtoms:String(released),claimableAtoms:String(due-released)};});
 require(e.amount>=outstanding&&mi.supply>=e.amount,'Escrow underfunded or inconsistent');return{status:'FINALIZED_CHAIN_STATE',supplyAtoms:String(mi.supply),escrowAtoms:String(e.amount),outstandingAtoms:String(outstanding),allocations};
}
export function review(transaction,m,kind,block){const message=transaction.serializeMessage();require(transaction.signatures.every(s=>!s.signature),'Review must be unsigned');return{schema:'senda.launch.review.v1',status:'UNSIGNED_NOT_SUBMITTED',kind,network:m.network,mint:m.mint.toBase58(),program:m.program.toBase58(),state:m.state.toBase58(),escrow:m.escrow.toBase58(),...block,messageSha256:hash(message),transactionBase64:transaction.serialize({requireAllSignatures:false,verifySignatures:false}).toString('base64')};}
export const messageHash=hash;
