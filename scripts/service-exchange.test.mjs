import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createPrivateKey,sign} from "node:crypto";
import {artifactSha256,checkArtifact,signingBytes,messageId,paymentReference,verifyExchange,USDC} from "../src/lib/protocols/service-exchange.mjs";
import {toBase58} from "../src/lib/ed25519-wallet.mjs";
import {dispatchService,scopeFor} from "../services/senda-gateway/core.mjs";
import {handleService} from "../services/senda-gateway/handler.mjs";
import {createSendaServicesClient} from "../services/senda-gateway/sdk/client.mjs";
import {exchangeService} from "../services/senda-gateway/exchange.mjs";
const fixture=JSON.parse(readFileSync(new URL("./fixtures/sxp-v1.json",import.meta.url),"utf8"));
const {now,expected}=fixture;
const context={tenant:"tenant-1",now};
const sample=()=>structuredClone(fixture.packet);
const key=n=>createPrivateKey({key:Buffer.concat([Buffer.from("302e020100300506032b657004220420","hex"),Buffer.alloc(32,n)]),format:"der",type:"pkcs8"});
const resign=(phase,e,n)=>{e.signature=toBase58(sign(null,signingBytes(phase,e.message),key(n)));};
const error=code=>e=>e.code===code;
const verify=p=>verifyExchange(p,context);
const sig=toBase58(Buffer.alloc(64,22));
const k=n=>toBase58(Buffer.alloc(32,n));
const env={SENDA_FINTECH_SOLANA_RPC:"https://rpc.example"};
const principal={tenantId:"tenant-1",scope:"payments:verify"};
function txFor(terms){
 const data=Buffer.alloc(10);data[0]=12;data.writeBigUInt64LE(BigInt(terms.cents)*10000n,1);data[9]=6;
 return {slot:42,transaction:{signatures:[sig],message:{accountKeys:[k(1),k(2),k(3),USDC,"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",terms.reference],header:{numRequiredSignatures:1,numReadonlySignedAccounts:0,numReadonlyUnsignedAccounts:3},instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:toBase58(data)}]}},meta:{err:null,preTokenBalances:[{accountIndex:2,owner:terms.recipient,mint:USDC,uiTokenAmount:{amount:"10",decimals:6}}],postTokenBalances:[{accountIndex:2,owner:terms.recipient,mint:USDC,uiTokenAmount:{amount:String(10n+BigInt(terms.cents)*10000n),decimals:6}}]}};
}
function rpc(tx,genesis="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"){
 return async(_,options)=>{
  const q=JSON.parse(options.body);
  assert.ok(["getGenesisHash","getTransaction"].includes(q.method));
  if(q.method==="getTransaction"){assert.equal(q.params[0],sig);assert.equal(q.params[1].commitment,"finalized");}
  return Response.json({jsonrpc:"2.0",id:q.id,result:q.method==="getGenesisHash"?genesis:tx});
 };
}
test("fixed wire vectors, four real Ed25519 signatures and deterministic payment reference",async()=>{
 const p=sample();
 for(const [phase,e] of Object.entries(p)){
  assert.equal(Buffer.from(signingBytes(phase,e.message)).toString("hex"),expected.byteHex[phase]);
  assert.equal(await messageId(phase,e.message),expected[phase+"Id"]);
 }
 const r=await verify(p);
 assert.equal(r.stage,"client-accepted");assert.equal(r.payment.reference,expected.reference);
 assert.equal(await paymentReference(r.offerId),expected.reference);
 assert.equal(r.paymentVerified,false);assert.equal(r.workloadVerified,false);assert.equal(r.executionAuthority,false);
 assert.deepEqual(await verify(p),r);
 assert.equal(await checkArtifact(new TextEncoder().encode("output"),r.commitments.outputSha256),true);
 assert.equal(await checkArtifact(new TextEncoder().encode("wrong"),r.commitments.outputSha256),false);
 assert.equal(await artifactSha256(new Uint8Array()),"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
});
test("every signed phase rejects mutation, foreign signer, and changed audience",async()=>{
 for(const phase of ["offer","acceptance","delivery","decision"]){
  const p=sample();p[phase].signature=toBase58(Buffer.alloc(64,8));
  await assert.rejects(verify(p),error("SXP_BAD_SIGNATURE"));
 }
 const p=sample();p.offer.message.priceCents++;
 await assert.rejects(verify(p),error("SXP_BAD_SIGNATURE"));
 await assert.rejects(verifyExchange(sample(),{...context,tenant:"foreign"}),error("SXP_CONTEXT_MISMATCH"));
 await assert.rejects(verifyExchange(sample(),{...context,buyer:k(9)}),error("SXP_CONTEXT_MISMATCH"));
 const a=sample();resign("acceptance",a.acceptance,4);
 await assert.rejects(verify(a),error("SXP_BAD_SIGNATURE"));
});
test("signed but inconsistent links, skipped phases, extra fields and late acceptance fail",async()=>{
 const x=sample();x.delivery.message.acceptanceId="f".repeat(64);resign("delivery",x.delivery,4);
 await assert.rejects(verify(x),error("SXP_DELIVERY_LINK_OR_TIME"));
 const y=sample();y.acceptance.message.acceptedAt=y.offer.message.acceptBy+1;resign("acceptance",y.acceptance,5);
 await assert.rejects(verifyExchange(y,{...context,now:now+20000}),error("SXP_ACCEPTANCE_LINK_OR_TIME"));
 const z=sample();z.acceptance=null;await assert.rejects(verify(z),error("SXP_MISSING_ACCEPTANCE"));
 const f=sample();f.offer.message.extra=true;await assert.rejects(verify(f),error("SXP_INVALID_FIELDS"));
 const i=sample();i.offer.message.priceCents=1.1;await assert.rejects(verify(i),error("SXP_INVALID_OFFER"));
 const j=sample();j.offer.message.buyer="1".repeat(33);await assert.rejects(verify(j),error("SXP_INVALID_KEY_OR_SIGNATURE"));
});
test("offer, accepted, delivered, dispute, deadline states are distinct",async()=>{
 const p=sample();p.decision=null;assert.equal((await verify(p)).stage,"provider-delivery-attested");
 p.delivery=null;assert.equal((await verify(p)).stage,"agreement-signed");
 const future={...context,now:p.offer.message.deliverBy+1};
 assert.equal((await verifyExchange(p,future)).stage,"delivery-deadline-passed");
 p.acceptance=null;assert.equal((await verify(p)).stage,"offer-open");
 assert.equal((await verifyExchange(p,future)).stage,"offer-expired");
 const d=sample();d.decision.message.decision="disputed";resign("decision",d.decision,5);
 assert.equal((await verify(d)).stage,"client-disputed");
});
test("gateway ties signed agreement to real adapter, exact transfer evidence only (RPC fixture)",async()=>{
 const p=sample(),r=await verify(p),tx=txFor(r.payment);
 const result=await dispatchService("protocol.exchange.payment",{packet:p,signature:sig},{env,principal,fetchImpl:rpc(tx)});
 assert.equal(result.transferTermsMatched,true);assert.equal(result.paymentVerified,false);
 assert.equal(result.payment.observation.slot,42);assert.equal(result.payment.observation.receivedRaw,"1250000");
 assert.equal(result.payerVerified,false);assert.equal(result.paymentTimeVerified,false);assert.equal(result.invoiceCredited,false);
 const wrong=txFor({...r.payment,cents:r.payment.cents+1});
 const mismatch=await exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{env,principal,request:rpc(wrong),now:()=>now});
 assert.equal(mismatch.transferTermsMatched,false);
 assert.equal(mismatch.payment.status,"terms-not-matched");
 const absent=await exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{env,principal,request:rpc(null),now:()=>now});
 assert.equal(absent.payment.status,"not-found-at-finality");
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{env,principal,request:rpc(tx,"wrong"),now:()=>now}),error("CHAIN_EVIDENCE_UNAVAILABLE"));
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig,recipient:k(7)},{env,principal,now:()=>now}),error("SXP_INVALID_FIELDS"));
});
test("tenant isolation, paid-only acceptance, no scope expansion",async()=>{
 const p=sample();
 assert.equal(scopeFor("protocol.exchange.payment"),"payments:verify");
 assert.equal(scopeFor("protocol.exchange.verify"),"agents:read");
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{principal:{...principal,scope:"agents:read"}}),error("SCOPE_DENIED"));
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{principal:{...principal,tenantId:"another"},now:()=>now}),error("SXP_CONTEXT_MISMATCH"));
 p.acceptance=p.delivery=p.decision=null;
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{principal,now:()=>now}),error("SXP_PAYMENT_NOT_APPLICABLE"));
 p.offer.message.priceCents=0;resign("offer",p.offer,4);
 const offerId=await messageId("offer",p.offer.message);
 p.acceptance={message:{offerId,acceptedAt:now-1000}};resign("acceptance",p.acceptance,5);
 assert.equal((await verify(p)).payment.reference,null);
 await assert.rejects(exchangeService("protocol.exchange.payment",{packet:p,signature:sig},{principal,now:()=>now}),error("SXP_PAYMENT_NOT_APPLICABLE"));
});
test("HTTP gateway & SDK use existing authenticated, audited non-executing response",async()=>{
 const token="A".repeat(43),queryLog=[];
 const sdk=createSendaServicesClient({origin:"https://senda.example",serviceToken:token,fetchImpl:async(url,init)=>{
  return handleService(new Request(url,init),{env:{SENDA_SERVICES_ENABLED:"true",DATABASE_URL:"postgres://unused"},queryFactory:async()=>async(q,args)=>{
   queryLog.push([q,args]);if(q.includes("senda_gateway_admit"))return [{tenant_id:"tenant-1",result_code:"OK"}];return [];
  }});
 }});
 const r=await sdk.verifyExchange(sample());assert.equal(r.stage,"client-accepted");assert.equal(r.financialExecution,false);
 assert.ok(queryLog.some(([q])=>q.includes("senda_service_audit")));
 assert.ok(!JSON.stringify(queryLog).includes(token));
});

test("accepted service creates exact unsigned wallet payment request, never a transfer",async()=>{
 const p=sample(),principal={tenantId:"tenant-1",scope:"payments:prepare"};
 assert.equal(scopeFor("protocol.exchange.request"),"payments:prepare");
 const r=await dispatchService("protocol.exchange.request",{packet:p},{principal});
 const uri=new URL(r.payment.uri);
 assert.equal(uri.pathname,p.offer.message.recipient);
 assert.equal(uri.searchParams.get("amount"),"1.25");
 assert.equal(uri.searchParams.get("spl-token"),USDC);
 assert.equal(uri.searchParams.get("reference"),expected.reference);
 assert.equal(r.signed,false);assert.equal(r.submitted,false);assert.equal(r.paymentVerified,false);
 p.decision=null;
 await assert.rejects(exchangeService("protocol.exchange.request",{packet:p},{principal,now:()=>now}),error("SXP_PAYMENT_REQUEST_NOT_APPLICABLE"));
 const d=sample();d.decision.message.decision="disputed";resign("decision",d.decision,5);
 await assert.rejects(exchangeService("protocol.exchange.request",{packet:d},{principal,now:()=>now}),error("SXP_PAYMENT_REQUEST_NOT_APPLICABLE"));
});
