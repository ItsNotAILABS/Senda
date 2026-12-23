/** Read-only Jupiter order integrity and signed-intent tickets for SENDA Liquify. */
import {createHmac,createHash,timingSafeEqual} from "node:crypto";
const ADDRESS=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RAW=/^[1-9][0-9]{0,19}$/;
const ID=/^[A-Za-z0-9_.:-]{8,150}$/;
const HASH=/^[0-9a-f]{64}$/;
const SECRET=/^[0-9a-f]{64,}$/i;
const U64=(1n<<64n)-1n;
const ROUTERS=new Set(["metis","jupiterz","dflow","okx"]);
export const rawAmount=v=>typeof v==="string"&&RAW.test(v)&&BigInt(v)<=U64;
export function assertIntent(v){
 if(!v||!ADDRESS.test(v.owner||"")||!ADDRESS.test(v.inputMint||"")||
 !ADDRESS.test(v.outputMint||"")||v.inputMint===v.outputMint||
 !rawAmount(v.amount)||!Number.isInteger(v.slippageBps)||
 v.slippageBps<1||v.slippageBps>100||
 (v.minimumOut!=null&&!rawAmount(v.minimumOut)))throw Error("LIQUIFY_INVALID_INTENT");
 return v;
}
export function assertOrder(v,intent){
 assertIntent(intent);
 if(!v||typeof v!=="object"||!rawAmount(v.outAmount)||
 !ID.test(v.requestId||"")||typeof v.transaction!=="string"||
 v.transaction.length<100||v.transaction.length>150000||
 !/^[A-Za-z0-9+/]+={0,2}$/.test(v.transaction)||!ROUTERS.has(v.router)||
 !Number.isInteger(v.feeBps)||v.feeBps<0||v.feeBps>100||
 (v.inputMint!=null&&v.inputMint!==intent.inputMint)||
 (v.outputMint!=null&&v.outputMint!==intent.outputMint)||
 (v.inAmount!=null&&v.inAmount!==intent.amount)||
 (v.taker!=null&&v.taker!==intent.owner)||
 (v.transactionVersion!=null&&String(v.transactionVersion)!=="0")||
 (intent.minimumOut!=null&&(!rawAmount(v.otherAmountThreshold)||
 BigInt(v.otherAmountThreshold)<BigInt(intent.minimumOut)))||
 (intent.minimumOut!=null&&BigInt(v.outAmount)<BigInt(intent.minimumOut)))
 throw Error("LIQUIFY_ORDER_INVALID_OR_UNSAFE");
 return v;
}
export const hashBytes=bytes=>{
 if(!(bytes instanceof Uint8Array)||bytes.length<32||bytes.length>150000)
 throw Error("LIQUIFY_INVALID_MESSAGE");
 return createHash("sha256").update(bytes).digest("hex");
};
function assertTicket(t){
 assertIntent(t);
 if(typeof t.userId!=="string"||!t.userId||t.userId.length>160||
 !ID.test(t.requestId||"")||!HASH.test(t.messageHash||"")||
 !HASH.test(t.otherSignaturesHash||"")||
 !rawAmount(t.outAmount)||!ROUTERS.has(t.router)||
 !Number.isInteger(t.feeBps)||t.feeBps<0||t.feeBps>100||
 !Number.isSafeInteger(t.issuedAt)||!Number.isSafeInteger(t.expiresAt)||
 !Number.isSafeInteger(t.lookupUntil)||t.expiresAt-t.issuedAt!==45000||
 t.lookupUntil-t.issuedAt!==2592000000)throw Error("LIQUIFY_INVALID_TICKET");
 return t;
}
export function makeTicket(data,secret,now=Date.now()){
 if(!SECRET.test(secret||""))throw Error("LIQUIFY_TICKET_SECRET_MISSING");
 const body=assertTicket({...data,issuedAt:now,expiresAt:now+45000,lookupUntil:now+2592000000});
 const token=Buffer.from(JSON.stringify(body)).toString("base64url");
 const mac=createHmac("sha256",Buffer.from(secret,"hex")).update(token).digest("base64url");
 return token+"."+mac;
}
export function readTicket(ticket,secret,userId,{now=Date.now(),lookup=false}={}){
 if(!SECRET.test(secret||""))throw Error("LIQUIFY_TICKET_SECRET_MISSING");
 if(typeof ticket!=="string"||ticket.length>4000||
 !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(ticket))throw Error("LIQUIFY_INVALID_TICKET");
 const [payload,provided]=ticket.split(".");
 const expected=createHmac("sha256",Buffer.from(secret,"hex")).update(payload).digest();
 const received=Buffer.from(provided,"base64url");
 if(expected.length!==received.length||!timingSafeEqual(expected,received))
 throw Error("LIQUIFY_INVALID_TICKET");
 let body;
 try{body=assertTicket(JSON.parse(Buffer.from(payload,"base64url").toString("utf8")))}
 catch{throw Error("LIQUIFY_INVALID_TICKET")}
 if(body.userId!==userId||now<body.issuedAt-2000||
 now>(lookup?body.lookupUntil:body.expiresAt))throw Error("LIQUIFY_TICKET_EXPIRED_OR_UNAUTHORIZED");
 return body;
}
export function chainOutcome(v){
 if(!v||!Number.isSafeInteger(v.slot)||v.slot<=0)return {status:"pending",slot:null};
 // An error on a non-finalized fork is not a terminal failure.
 if(v.err!=null)return v.confirmationStatus==="finalized"
  ? {status:"failed",slot:v.slot}
  : {status:"pending",slot:null};
 if(v.err===null&&v.confirmationStatus==="finalized")return {status:"finalized",slot:v.slot};
 if(v.err===null&&v.confirmationStatus==="confirmed")return {status:"confirmed",slot:v.slot};
 return {status:"pending",slot:null};
}
export function providerOutcome(v){
 if(!v||!["Success","Failed"].includes(v.status))throw Error("LIQUIFY_PROVIDER_RESPONSE_INVALID");
 return {status:v.status,signature:typeof v.signature==="string"?v.signature:null,
 totalInput:rawAmount(v.totalInputAmount)?v.totalInputAmount:null,
 totalOutput:rawAmount(v.totalOutputAmount)?v.totalOutputAmount:null,
 code:Number.isSafeInteger(v.code)?v.code:null};
}
