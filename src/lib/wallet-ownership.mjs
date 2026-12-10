/**
 * Senda wallet-ownership proof for private cross-device receipt access.
 * This is not custody, a spending permit, or proof of fiat settlement.
 * Uses Node's Ed25519 verifier against an actual Solana 32-byte public key.
 */
import {randomBytes,randomUUID,createHash,createPublicKey,verify as ed25519Verify} from "node:crypto";
import {readVerifiedReceiptPage} from "./wallet-chain-receipt-index.mjs";
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const ADDRESS=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const HEX_SIGNATURE=/^[0-9a-f]{128}$/;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SPKI_ED25519=Buffer.from("302a300506032b6570032100","hex");
function base58Bytes(value){
 if(typeof value!=="string"||!ADDRESS.test(value))throw Error("INVALID_SOLANA_WALLET");
 let n=0n;
 for(const symbol of value){
  const idx=ALPHABET.indexOf(symbol);
  if(idx<0)throw Error("INVALID_SOLANA_WALLET");
  n=n*58n+BigInt(idx);
 }
 const body=[];
 while(n>0n){body.unshift(Number(n&255n));n>>=8n;}
 const zeros=value.match(/^1*/)?.[0].length??0;
 const bytes=Buffer.from([...Array(zeros).fill(0),...body]);
 if(bytes.length!==32)throw Error("INVALID_SOLANA_PUBLIC_KEY");
 return bytes;
}
function userFingerprint(userId){
 if(typeof userId!=="string"||userId.length<1||userId.length>256)throw Error("INVALID_AUTHENTICATED_USER");
 return createHash("sha256").update(userId).digest("hex");
}
function canonicalDomain(domain){
 if(typeof domain!=="string"||!/^[a-z0-9.-]{3,180}$/.test(domain)||domain.startsWith(".")||domain.endsWith("."))
  throw Error("INVALID_CANONICAL_DOMAIN");
 return domain;
}
export function walletLinkMessage({wallet,userId,nonce,expiresAt,domain="senda.pocketnova.app"}){
 base58Bytes(wallet);
 if(typeof nonce!=="string"||!/^[a-f0-9]{64}$/.test(nonce)||
   !Number.isSafeInteger(expiresAt)||expiresAt<=0)throw Error("INVALID_CHALLENGE");
 return [
  "SENDA WALLET OWNERSHIP v1",
  "Domain: "+canonicalDomain(domain),
  "Network: solana-mainnet-beta",
  "Wallet: "+wallet,
  "Account fingerprint: "+userFingerprint(userId),
  "Challenge: "+nonce,
  "Expires (Unix ms): "+expiresAt,
  "Purpose: link this wallet for account-scoped chain receipt history.",
  "This signature cannot authorize a transfer, trade, or delegated spending."
 ].join("\n");
}
function assertQuery(query){
 if(typeof query!=="function")throw Error("DURABLE_WALLET_LINK_STORE_REQUIRED");
}
/**
 * Challenge is bound to an authenticated session user and a fixed canonical host.
 * Row is persisted BEFORE returning the exact message that the wallet must sign.
 */
export async function issueWalletLink({query,userId,wallet,domain="senda.pocketnova.app",
 now=Date.now,nonceFactory=()=>randomBytes(32).toString("hex"),idFactory=randomUUID}={}){
 assertQuery(query);
 userFingerprint(userId);base58Bytes(wallet);canonicalDomain(domain);
 const quota=await query(
  "INSERT INTO senda_wallet_link_quota(user_id,window_start,issued_count) "+
  "VALUES ($1,to_timestamp(floor(extract(epoch from now())/300)*300),1) "+
  "ON CONFLICT (user_id,window_start) DO UPDATE SET "+
  "issued_count=senda_wallet_link_quota.issued_count+1 "+
  "WHERE senda_wallet_link_quota.issued_count<5 RETURNING issued_count",
  [userId]
 );
 if(!Array.isArray(quota)||quota.length!==1)throw Error("WALLET_CHALLENGE_RATE_LIMITED");
 const issuedAt=now(),expiresAt=issuedAt+300000;
 if(!Number.isSafeInteger(issuedAt)||issuedAt<1)throw Error("INVALID_CLOCK");
 const id=idFactory(),nonce=nonceFactory();
 if(!ID.test(id)||!/^[0-9a-f]{64}$/.test(nonce))throw Error("INVALID_ENTROPY");
 const message=walletLinkMessage({wallet,userId,nonce,expiresAt,domain});
 const rows=await query(
  "INSERT INTO senda_wallet_link_challenge (id,user_id,wallet_address,message,expires_at) "+
  "VALUES ($1,$2,$3,$4,to_timestamp($5::double precision/1000)) RETURNING id",
  [id,userId,wallet,message,expiresAt]
 );
 if(!Array.isArray(rows)||rows.length!==1)throw Error("WALLET_CHALLENGE_NOT_STORED");
 return Object.freeze({challengeId:id,wallet,message,expiresAt,network:"solana-mainnet-beta",
  authority:"proof-of-control-only"});
}
export function verifyWalletMessage({wallet,message,signatureHex}={}){
 const pub=base58Bytes(wallet);
 if(typeof message!=="string"||message.length<100||message.length>1024||
    typeof signatureHex!=="string"||!HEX_SIGNATURE.test(signatureHex))
  return false;
 const key=createPublicKey({key:Buffer.concat([SPKI_ED25519,pub]),format:"der",type:"spki"});
 return ed25519Verify(null,Buffer.from(message,"utf8"),key,Buffer.from(signatureHex,"hex"));
}
/**
 * First verify against the saved, immutable challenge. Then consume via an
 * single Postgres statement combining challenge consumption and wallet-link insertion.
 * A failed or conflicting account claim cannot partially persist a wallet link.
 */
export async function confirmWalletLink({query,userId,challengeId,signatureHex,now=Date.now}={}){
 assertQuery(query);userFingerprint(userId);
 if(typeof challengeId!=="string"||!ID.test(challengeId)||
    typeof signatureHex!=="string"||!HEX_SIGNATURE.test(signatureHex))
  throw Error("INVALID_WALLET_PROOF");
 const found=await query(
  "SELECT wallet_address,message,extract(epoch from expires_at)*1000 AS expires_ms "+
  "FROM senda_wallet_link_challenge WHERE id=$1 AND user_id=$2 AND consumed_at IS NULL AND expires_at>now()",
  [challengeId,userId]
 );
 if(!Array.isArray(found)||found.length!==1)throw Error("CHALLENGE_EXPIRED_OR_USED");
 const challenge=found[0];
 if(!(Number(challenge.expires_ms)>now())||
    !verifyWalletMessage({wallet:challenge.wallet_address,message:challenge.message,signatureHex}))
  throw Error("WALLET_SIGNATURE_NOT_VERIFIED");
 const linked=await query(
  "WITH consumed AS (UPDATE senda_wallet_link_challenge AS challenge "+
  "SET consumed_at=now() WHERE challenge.id=$1::uuid AND challenge.user_id=$2 "+
  "AND challenge.wallet_address=$3 AND challenge.message=$4 "+
  "AND challenge.consumed_at IS NULL AND challenge.expires_at>now() "+
  "AND NOT EXISTS (SELECT 1 FROM senda_wallet_owner_link AS link "+
  "WHERE link.network='mainnet-beta' AND link.wallet_address=challenge.wallet_address "+
  "AND link.user_id<>$2) RETURNING wallet_address), "+
  "linked AS (INSERT INTO senda_wallet_owner_link "+
  "(network,wallet_address,user_id,challenge_id) "+
  "SELECT 'mainnet-beta',wallet_address,$2,$1::uuid FROM consumed WHERE true "+
  "ON CONFLICT (network,wallet_address) DO UPDATE "+
  "SET verified_at=now(),challenge_id=EXCLUDED.challenge_id "+
  "WHERE senda_wallet_owner_link.user_id=EXCLUDED.user_id RETURNING wallet_address) "+
  "SELECT wallet_address FROM linked",
  [challengeId,userId,challenge.wallet_address,challenge.message]
 );
 if(!Array.isArray(linked)||linked.length!==1||linked[0].wallet_address!==challenge.wallet_address)
  throw Error("CHALLENGE_EXPIRED_USED_OR_WALLET_OWNERSHIP_CONFLICT");
 return Object.freeze({linked:true,wallet:challenge.wallet_address,network:"mainnet-beta",
  authority:"wallet-ownership-proof",spendingAuthorized:false});
}
export async function listOwnedWallets({query,userId}={}){
 assertQuery(query);userFingerprint(userId);
 const rows=await query(
  "SELECT wallet_address,network,verified_at::text AS verified_at "+
  "FROM senda_wallet_owner_link WHERE user_id=$1 ORDER BY verified_at DESC LIMIT 50",[userId]);
 if(!Array.isArray(rows))throw Error("WALLET_LINK_STORE_UNAVAILABLE");
 return rows;
}
export async function readOwnedReceiptPage({query,userId,wallet,limit=20,cursor=null}={}){
 assertQuery(query);userFingerprint(userId);base58Bytes(wallet);
 const owned=await query(
  "SELECT wallet_address FROM senda_wallet_owner_link "+
  "WHERE user_id=$1 AND network='mainnet-beta' AND wallet_address=$2",[userId,wallet]
 );
 if(!Array.isArray(owned)||owned.length!==1||owned[0].wallet_address!==wallet)throw Error("WALLET_OWNERSHIP_REQUIRED");
 const page=await readVerifiedReceiptPage(query,{owner:wallet,limit,cursor});
 return {...page,wallet,network:"mainnet-beta",spendingAuthorized:false,
  scope:"session-and-wallet-verified-public-chain-history"};
}
