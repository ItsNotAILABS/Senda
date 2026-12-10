/**
 * Local-only Senda Actions HTTP interface.
 * No open CORS, no financial signing, no user-provided shell commands.
 * Intended to be placed behind a private operator/agent gateway.
 */
import http from "node:http";
import {createHash,timingSafeEqual} from "node:crypto";
import {listActions,runAction,readActionReceipt} from "./core.mjs";

const constantTimeBearer=(header,secret)=>{
 if(typeof header!=="string"||!header.startsWith("Bearer ")||
    typeof secret!=="string"||secret.length<32)return false;
 const a=createHash("sha256").update(header.slice(7)).digest();
 const b=createHash("sha256").update(secret).digest();
 return timingSafeEqual(a,b);
};
const json=(res,status,data)=>{
 res.writeHead(status,{"content-type":"application/json; charset=utf-8",
  "cache-control":"no-store","x-content-type-options":"nosniff",
  "referrer-policy":"no-referrer"});
 res.end(JSON.stringify(data));
};
export function createActionsServer({config,operatorToken,readToken=operatorToken,
 executor,logger=()=>{}}={}){
 if(typeof operatorToken!=="string"||operatorToken.length<32||
   typeof readToken!=="string"||readToken.length<32||
   !config||typeof logger!=="function")throw Error("SENDA_ACTIONS_PRIVATE_AUTH_REQUIRED");
 return http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url||"/","http://localhost");
   if(url.search||url.hash)return json(res,400,{error:"INVALID_REQUEST"});
   // Restrict Host header to loopback aliases. No trusted reverse proxy by default.
   const host=(req.headers.host||"").split(":")[0].toLowerCase();
   if(!["127.0.0.1","localhost","[::1]"].includes(host))
    return json(res,403,{error:"LOCALHOST_ONLY"});
   const bearer=req.headers.authorization;
   if(!constantTimeBearer(bearer,readToken)&&!constantTimeBearer(bearer,operatorToken))
    return json(res,401,{error:"UNAUTHORIZED"});
   if(req.method==="GET"&&url.pathname==="/v1/actions"){
    return json(res,200,{schema:"senda.actions.catalog.v1",actions:listActions(),liveTransfersEnabled:false});
   }
   if(req.method==="GET"&&/^\/v1\/receipts\/[a-f0-9-]{36}$/.test(url.pathname)){
    const result=await readActionReceipt(config,url.pathname.split("/").at(-1));
    return json(res,200,result);
   }
   if(req.method==="POST"&&url.pathname==="/v1/actions/run"){
    if(!constantTimeBearer(bearer,operatorToken))return json(res,403,{error:"OPERATOR_ONLY"});
    let body="";
    for await(const chunk of req){
     body+=String(chunk);
     if(Buffer.byteLength(body)>2048)return json(res,413,{error:"PAYLOAD_TOO_LARGE"});
    }
    let data;
    try{data=JSON.parse(body)}catch{return json(res,400,{error:"INVALID_JSON"})}
    if(!data||typeof data!=="object"||Object.keys(data).some(k=>k!=="actionId")||
      typeof data.actionId!=="string")return json(res,400,{error:"INVALID_ACTION_INPUT"});
    const result=await runAction(config,{actionId:data.actionId,
     requestedBy:"authenticated-operator",...(executor?{executor}:{})});
    logger({at:new Date().toISOString(),actionId:result.actionId,runId:result.runId,status:result.status});
    return json(res,result.status==="PASSED"?200:422,{
     schema:result.schema,actionId:result.actionId,runId:result.runId,
     status:result.status,moneyMoved:false,productionCertified:false
    });
   }
   return json(res,404,{error:"NOT_FOUND"});
  }catch(e){
   // Keep internal path, child process output and credentials out of HTTP errors.
   if(String(e?.message)==="WORKSPACE_BUSY")return json(res,409,{error:"WORKSPACE_BUSY"});
   return json(res,503,{error:"ACTIONS_UNAVAILABLE"});
  }
 });
}
