import ts from "typescript";
import { promises as fs } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { PublicKey, Transaction } from "@solana/web3.js";
import { JOURNAL_KEY, listTransactions } from "../src/lib/tx-journal.mjs";
import { firstSignatureFromWire } from "../src/lib/spl-instructions.mjs";

const project = fileURLToPath(new URL("../", import.meta.url));
const payer = new PublicKey(Uint8Array.from({ length: 32 }, (_, i) => i + 1));
const recipient = new PublicKey(Uint8Array.from({ length: 32 }, (_, i) => i + 40));
const hash = new PublicKey(Uint8Array.from({ length: 32 }, (_, i) => i + 70)).toBase58();
const changedHash = new PublicKey(Uint8Array.from({ length: 32 }, (_, i) => i + 110)).toBase58();
const input = { owner: payer.toBase58(), to: recipient.toBase58(), cents: 123, memo: "fixture" };
const fakeSignature = Uint8Array.from({ length: 64 }, (_, i) => 80 + i);
const boundary = {
 "phantom": "export const rpc=(...x)=>globalThis.__sendaTest.rpc(...x);export const requirePhantom=()=>globalThis.__sendaTest.wallet;export const signAndBroadcast=()=>{throw new Error('legacy signer invoked')};export const signCovered=signAndBroadcast;",
 "send-cover": "export const coverUsdc=()=>{throw new Error('cover invoked')};",
 "jup-sign": "export const ensureFeeSol=()=>{throw new Error('top-up invoked')};",
 "spend-cap": "export const spendCap=()=>100;",
 "trade-log": "export const fileFill=(x)=>globalThis.__sendaTest.desk.push(x);",
 "address-risk": "export const addressRisk=()=>({stop:false});export const rememberPayee=()=>{};",
 "slot": `export const slotHash=async()=>({hash:${JSON.stringify(hash)},lastValidBlockHeight:1000,microLamports:5000});import { ComputeBudgetProgram } from "@solana/web3.js"; export const priorityIx=(microLamports)=>ComputeBudgetProgram.setComputeUnitPrice({microLamports});`,
 "vault-park": "export const isVaultReturn=()=>false;export const refuseVaultAddress=()=>{};",
};
async function isolatedEntrypoint(dir) {
 for(const [n,contents] of Object.entries(boundary)) await fs.writeFile(resolve(dir,n+".mjs"),contents);
 const source=await fs.readFile(resolve(project,"src/lib/solana-pay.ts"),"utf8");
 const substitutions=[];
 const adapted=source.replace(/"@\/lib\/([^"]+)"/g,(_,n)=>{
   substitutions.push(n);
   return JSON.stringify(Object.hasOwn(boundary,n)?"./"+n+".mjs":pathToFileURL(resolve(project,"src/lib",n)).href);
 });
 for(const n of substitutions.filter(n=>!Object.hasOwn(boundary,n))) await fs.access(resolve(project,"src/lib",n));
 const {outputText}=ts.transpileModule(adapted,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}});
 const file=resolve(dir,"subject.mjs");
 await fs.writeFile(file,outputText);
 return import(pathToFileURL(file).href);
}
function fixture({mutate=false,simulateError=false,broadcastError=false,noSigner=false,rejectStorage=false}={}) {
 const calls=[],desk=[],data=new Map();
 let expectedSig;
 const storage={getItem:k=>data.get(k)??null,setItem(k,v){if(rejectStorage&&k===JOURNAL_KEY)throw new Error("unavailable");data.set(k,v);}};
 const wallet={publicKey:payer};
 if(!noSigner)wallet.signTransaction=async(tx)=>{
   calls.push("sign");
   assert.equal(tx.recentBlockhash,hash);
   assert.equal(tx.instructions[1].data[0],1);
   const ix=tx.instructions[2];
   assert.equal(ix.data[0],12);assert.equal(ix.data.readBigUInt64LE(1),1_230_000n);assert.equal(ix.data[9],6);
   assert.equal(ix.keys[3].pubkey.toBase58(),payer.toBase58());
   if(mutate)tx.recentBlockhash=changedHash;
   // No cryptographic signing: these nonzero fixture bytes cannot be accepted by Solana.
   tx.addSignature(payer,Buffer.from(fakeSignature));
   return {serialize:()=>tx.serialize({verifySignatures:false})};
 };
 const rpc=async(method,[first,options])=>{
  calls.push(method);
  if(method==="simulateTransaction"){
    assert.equal(options.sigVerify,true);
    assert.equal(listTransactions(storage,input.owner).length,0);
    if(simulateError)return {};
    assert.equal(Transaction.from(Buffer.from(first,"base64")).recentBlockhash,hash);
    return {value:{err:null}};
  }
  if(method==="sendTransaction"){
    expectedSig=firstSignatureFromWire(Buffer.from(first,"base64"));
    const rows=listTransactions(storage,input.owner);
    assert.equal(rows.length,1);assert.equal(rows[0].signature,expectedSig);assert.equal(rows[0].status,"pending");
    assert.equal(rows[0].lastValidBlockHeight,1000);
    if(broadcastError)throw new Error("transport interrupted");
    return expectedSig;
  }
  if(method==="getSignatureStatuses"){
    assert.deepEqual(first,[expectedSig]);assert.equal(options.searchTransactionHistory,true);
    return {value:[{err:null,confirmationStatus:"finalized"}]};
  }
  throw new Error(`Unexpected request ${method}`);
 };
 return {storage,wallet,rpc,calls,desk};
}
test("real wallet entry point uses exact instruction bytes and journals before the only mocked broadcast",async(t)=>{
 const dir=await fs.mkdtemp(resolve(project,".money-integration-"));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const {payFriendUsdc,usdcPayRequest,assetPayLink}=await isolatedEntrypoint(dir);
 // Ensure no accidental I/O if an unexpected network call escapes the mock boundary.
 const realFetch=globalThis.fetch;
 globalThis.fetch=()=>{throw new Error("No network allowed");};
 t.after(()=>{globalThis.fetch=realFetch;delete globalThis.window;delete globalThis.__sendaTest;});
 const run=(f)=>{globalThis.window={localStorage:f.storage};globalThis.__sendaTest=f;return payFriendUsdc(input);};

 const ok=fixture();const receipt=await run(ok);
 assert.deepEqual(ok.calls,["sign","simulateTransaction","sendTransaction","getSignatureStatuses"]);
 assert.equal(listTransactions(ok.storage,input.owner)[0].status,"finalized");
 assert.equal(ok.desk[0].signature,receipt.signature);
 assert.equal(new URL(usdcPayRequest(input.to,123,"x").url).searchParams.get("amount"),"1.23");
 const code=new URL(assetPayLink("USDC",input.to,0,"code"));
 assert.equal(code.searchParams.has("amount"),false);assert.ok(code.searchParams.has("spl-token"));

 for(const f of [fixture({mutate:true}),fixture({simulateError:true}),fixture({noSigner:true}),fixture({rejectStorage:true})]){
   await assert.rejects(run(f),e=>e.notBroadcast===true);
   assert.equal(f.calls.includes("sendTransaction"),false);
 }
 const deferred=fixture({broadcastError:true});
 await assert.rejects(run(deferred),e=>e.uncertain===true);
 assert.equal(listTransactions(deferred.storage,input.owner)[0].status,"pending");
 await assert.rejects(run(deferred),e=>e.uncertain===true&&/may already be on-chain/.test(e.message));
 assert.equal(deferred.calls.filter(x=>x==="sendTransaction").length,1);
});
