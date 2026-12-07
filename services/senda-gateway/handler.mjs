/**
 * Senda internal service API. Authenticated, scoped, rate-limited and non-executing.
 * API tokens, upstream secrets and user funds never appear in responses or audit rows.
 */
import {randomUUID} from "node:crypto";
import {SendaGatewayError,authorizeService,dispatchService,scopeFor} from "./core.mjs";
const MAX_BODY=8192;
const response=(status,body)=>Response.json(body,{status,headers:{
 "cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"
}});
async function parseBody(request){
 const length=request.headers.get("content-length");
 if(length!==null&&(!/^[0-9]+$/.test(length)||Number(length)>MAX_BODY))
  throw new SendaGatewayError(413,"PAYLOAD_TOO_LARGE");
 if(!request.body)throw new SendaGatewayError(400,"BODY_REQUIRED");
 const reader=request.body.getReader(),chunks=[];let size=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   size+=value.byteLength;if(size>MAX_BODY)throw new SendaGatewayError(413,"PAYLOAD_TOO_LARGE");
   chunks.push(Buffer.from(value));
  }
 }catch(e){await reader.cancel().catch(()=>{});throw e;}
 if(!size)throw new SendaGatewayError(400,"BODY_REQUIRED");
 let json;
 try{json=JSON.parse(Buffer.concat(chunks,size).toString("utf8"));}
 catch{throw new SendaGatewayError(400,"INVALID_JSON");}
 if(!json||typeof json!=="object"||Array.isArray(json)||
    Object.keys(json).some(k=>!["action","args"].includes(k))||
    typeof json.action!=="string"||!json.args||
    typeof json.args!=="object"||Array.isArray(json.args))
  throw new SendaGatewayError(400,"INVALID_REQUEST");
 return json;
}
function bearer(request){
 const value=request.headers.get("authorization")??"";
 return /^Bearer [A-Za-z0-9_-]{32,256}$/.test(value)?value.slice(7):null;
}
export async function handleSendaService(request,{
 env=process.env,queryFactory,dispatch=dispatchService,clock=()=>Date.now()
}={}){
 const requestId=randomUUID();
 if(request.method!=="POST")return response(405,{ok:false,code:"METHOD_NOT_ALLOWED",requestId});
 if(env.SENDA_SERVICES_ENABLED!=="true"||!env.DATABASE_URL?.trim())
  return response(503,{ok:false,code:"SERVICE_DISABLED",requestId});
 const token=bearer(request);
 if(!token)return response(401,{ok:false,code:"UNAUTHORIZED",requestId});
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))
  return response(415,{ok:false,code:"JSON_REQUIRED",requestId});
 let body;
 try{body=await parseBody(request);}
 catch(e){return response(e instanceof SendaGatewayError?e.status:400,
   {ok:false,code:e instanceof SendaGatewayError?e.code:"INVALID_REQUEST",requestId});}
 const scope=scopeFor(body.action);
 if(!scope)return response(404,{ok:false,code:"ACTION_NOT_FOUND",requestId});
 let query,identity;
 try{
  if(typeof queryFactory!=="function")throw Error("Query factory unavailable");
  query=await queryFactory();
  identity=await authorizeService({query,token,scope});
 }catch(e){return response(e instanceof SendaGatewayError?e.status:503,
  {ok:false,code:e instanceof SendaGatewayError?e.code:"AUTH_UNAVAILABLE",requestId});}
 const start=clock();
 let result,status=200,code="OK";
 try{result=await dispatch(body.action,body.args,{env,tenantId:identity.tenantId});}
 catch(e){status=e instanceof SendaGatewayError?e.status:503;
  code=e instanceof SendaGatewayError?e.code:"UPSTREAM_UNAVAILABLE";}
 // Before acknowledging a result, persist a minimal durable audit record.
 try{
  await query(
   "INSERT INTO senda_service_audit (tenant_id,key_suffix,action,request_id,result_code,elapsed_ms) VALUES ($1,$2,$3,$4,$5,$6)",
   [identity.tenantId,identity.keyHash.slice(-12),body.action,requestId,code,
    Math.min(120000,Math.max(0,Math.trunc(clock()-start)))]
  );
 }catch{return response(503,{ok:false,code:"AUDIT_STORE_UNAVAILABLE",requestId});}
 return status===200?response(200,{ok:true,schema:"senda.services.response.v1",requestId,
  action:body.action,data:result,execution:"not-authorized-by-api"}):
  response(status,{ok:false,code,requestId});
}
