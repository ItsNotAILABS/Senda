import test from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,sign} from "node:crypto";
import {
 walletLinkMessage,verifyWalletMessage,issueWalletLink,confirmWalletLink,
 listOwnedWallets,readOwnedReceiptPage
} from "../src/lib/wallet-ownership.mjs";

const {privateKey,publicKey}=generateKeyPairSync("ed25519");
const ALPHABET="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function base58(bytes){
 let number=BigInt("0x"+Buffer.from(bytes).toString("hex"));
 let output="";
 while(number>0n){output=ALPHABET[Number(number%58n)]+output;number/=58n;}
 const zeros=[...bytes].findIndex(x=>x!==0);
 return "1".repeat(zeros<0?bytes.length:zeros)+output;
}
const wallet=base58(publicKey.export({format:"der",type:"spki"}).subarray(-32));
const other=base58(generateKeyPairSync("ed25519").publicKey.export({format:"der",type:"spki"}).subarray(-32));
const NOW=1796850000000;
function database(){
 const challenges=new Map(),links=new Map(),calls=[];
 let count=0;
 const query=async(sql,params)=>{
  calls.push({sql,params});
  if(sql.includes("INSERT INTO senda_wallet_link_quota")){
   if(count>=5)return [];
   count++;return [{issued_count:count}];
  }
  if(sql.includes("INSERT INTO senda_wallet_link_challenge")){
   const [id,userId,addr,message,expiresAt]=params;
   challenges.set(id,{id,userId,wallet:addr,message,expiresAt,consumed:false});
   return [{id}];
  }
  if(sql.startsWith("SELECT wallet_address,message")){
   const [id,userId]=params;
   const c=challenges.get(id);
   if(!c||c.userId!==userId||c.consumed)return [];
   return [{wallet_address:c.wallet,message:c.message,expires_ms:c.expiresAt}];
  }
  if(sql.startsWith("WITH consumed AS")){
   const [id,userId,addr,message]=params;
   const c=challenges.get(id);
   if(!c||c.consumed||c.userId!==userId||c.wallet!==addr||c.message!==message||
      links.has(addr)&&links.get(addr)!==userId)return [];
   c.consumed=true;links.set(addr,userId);
   return [{wallet_address:addr}];
  }
  if(sql.includes("SELECT wallet_address,network,verified_at")){
   const userId=params[0];
   return [...links].filter(([,u])=>u===userId)
    .map(([a])=>({wallet_address:a,network:"mainnet-beta",verified_at:"2026-12-09T00:00:00Z"}));
  }
  if(sql.includes("FROM senda_wallet_owner_link WHERE user_id=$1")){
   const [userId,addr]=params;
   return links.get(addr)===userId?[{wallet_address:addr}]:[];
  }
  if(sql.includes("FROM wallet_chain_receipt")){
   assert.equal(params[0],"mainnet-beta");
   assert.equal(params[1],wallet);
   return [];
  }
  throw Error("UNEXPECTED_SQL");
 };
 return {query,calls,links,challenges};
}
const signatureHex=message=>sign(null,Buffer.from(message,"utf8"),privateKey).toString("hex");

test("canonical challenge is domain/user/wallet bound and cannot authorize spending",()=>{
 const msg=walletLinkMessage({wallet,userId:"user-A",nonce:"f".repeat(64),expiresAt:NOW+300000});
 assert.match(msg,/SENDA WALLET OWNERSHIP v1/);
 assert.match(msg,/Purpose: link this wallet/);
 assert.match(msg,/cannot authorize a transfer/);
 assert.equal(verifyWalletMessage({wallet,message:msg,signatureHex:signatureHex(msg)}),true);
 assert.equal(verifyWalletMessage({wallet:other,message:msg,signatureHex:signatureHex(msg)}),false);
 assert.equal(verifyWalletMessage({wallet,message:msg+"!",signatureHex:signatureHex(msg)}),false);
 assert.equal(verifyWalletMessage({wallet,message:msg,signatureHex:"0".repeat(128)}),false);
});

test("one-time challenge can link owned wallet exactly once with real Ed25519",async()=>{
 const db=database();
 const issued=await issueWalletLink({query:db.query,userId:"user-A",wallet,now:()=>NOW});
 assert.equal(issued.authority,"proof-of-control-only");
 assert.equal(issued.expiresAt,NOW+300000);
 const result=await confirmWalletLink({query:db.query,userId:"user-A",
  challengeId:issued.challengeId,signatureHex:signatureHex(issued.message),now:()=>NOW+1});
 assert.equal(result.linked,true);
 assert.equal(result.spendingAuthorized,false);
 assert.equal(result.wallet,wallet);
 assert.deepEqual((await listOwnedWallets({query:db.query,userId:"user-A"})).map(x=>x.wallet_address),[wallet]);
 await assert.rejects(confirmWalletLink({query:db.query,userId:"user-A",
  challengeId:issued.challengeId,signatureHex:signatureHex(issued.message),now:()=>NOW+2}),/EXPIRED_OR_USED/);
 const atomic=db.calls.find(x=>x.sql.startsWith("WITH consumed AS"));
 assert.match(atomic.sql,/UPDATE senda_wallet_link_challenge/);
 assert.match(atomic.sql,/ON CONFLICT/);
});

test("cross-user wallet claim and expired or tampered proofs are rejected",async()=>{
 const db=database();
 const original=await issueWalletLink({query:db.query,userId:"A",wallet,now:()=>NOW});
 await confirmWalletLink({query:db.query,userId:"A",challengeId:original.challengeId,
  signatureHex:signatureHex(original.message),now:()=>NOW+1});
 const competing=await issueWalletLink({query:db.query,userId:"B",wallet,now:()=>NOW+2});
 await assert.rejects(confirmWalletLink({query:db.query,userId:"B",challengeId:competing.challengeId,
  signatureHex:signatureHex(competing.message),now:()=>NOW+3}),/OWNERSHIP_CONFLICT/);
 assert.equal(db.links.get(wallet),"A");
 const bad=await issueWalletLink({query:db.query,userId:"A",wallet,now:()=>NOW+5});
 await assert.rejects(confirmWalletLink({query:db.query,userId:"A",challengeId:bad.challengeId,
  signatureHex:signatureHex(bad.message),now:()=>NOW+300006}),/WALLET_SIGNATURE_NOT_VERIFIED/);
 const tampered=await issueWalletLink({query:db.query,userId:"A",wallet,now:()=>NOW+10});
 await assert.rejects(confirmWalletLink({query:db.query,userId:"A",challengeId:tampered.challengeId,
  signatureHex:"a".repeat(128),now:()=>NOW+11}),/WALLET_SIGNATURE_NOT_VERIFIED/);
});

test("durable challenge creation limits and no fake receipt authorization",async()=>{
 const db=database();
 for(let i=0;i<5;i++)await issueWalletLink({query:db.query,userId:"A",wallet,now:()=>NOW+i});
 await assert.rejects(issueWalletLink({query:db.query,userId:"A",wallet,now:()=>NOW+6}),/RATE_LIMITED/);
 await assert.rejects(readOwnedReceiptPage({query:db.query,userId:"B",wallet}),/OWNERSHIP_REQUIRED/);
 const first=db.challenges.values().next().value;
 await confirmWalletLink({query:db.query,userId:"A",challengeId:first.id,
  signatureHex:signatureHex(first.message),now:()=>NOW+1});
 const page=await readOwnedReceiptPage({query:db.query,userId:"A",wallet});
 assert.equal(page.spendingAuthorized,false);
 assert.equal(page.scope,"session-and-wallet-verified-public-chain-history");
 assert.deepEqual(page.rows,[]);
});
