import {randomUUID} from "node:crypto";
import {SendaGatewayError,authorizeService,dispatchService,scopeFor} from "./core.mjs";
const json=(status,body)=>Response.json(body,{status,headers:{"cache-control":"no-store","x-content-type-options":"nosniff"}});
async function parse(request){
 const len=request.headers.get("content-length");
 if(len && (!/^\d+$/.test(len)||Number(len)>8192))throw new SendaGatewayError(413,"BODY_TOO_LARGE");
 const reader=request.body?.getReader();
 if(!reader)throw new SendaGatewayError(400,"BODY_REQUIRED");
 const parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
  if(size>8192)throw new SendaGatewayError(413,"BODY_TOO_LARGE");parts.push(Buffer.from(value));}}
 catch(e){await reader.cancel().catch(()=>{});throw e;}
 let body;try{body=JSON.parse(Buffer.concat(parts).toString("utf8"));}catch{throw new SendaGatewayError(400,"BAD_JSON");}
 if(!body||Array.isArray(body)||typeof body!=="object"||Object.keys(body).some(k=>!["action","args"].includes(k))||
   typeof body.action!=="string"||!body.args||typeof body.args!=="object"||Array.isArray(body.args))
  throw new SendaGatewayError(400,"BAD_REQUEST");
 return body;
}
export async function handleService(request,{env=process.env,queryFactory,dispatch=dispatchService,now=Date.now}={}){
 const requestId=randomUUID();
 if(request.method!=="POST")return json(405,{ok:false,code:"METHOD_NOT_ALLOWED",requestId});
 if(env.SENDA_SERVICES_ENABLED!=="true"||!env.DATABASE_URL?.trim())
  return json(503,{ok:false,code:"SERVICE_DISABLED",requestId});
 const auth=request.headers.get("authorization")??"";
 if(!/^Bearer [A-Za-z0-9_-]{32,256}$/.test(auth))return json(401,{ok:false,code:"UNAUTHORIZED",requestId});
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))
  return json(415,{ok:false,code:"JSON_REQUIRED",requestId});
 let body;try{body=await parse(request);}catch(e){
  return json(e instanceof SendaGatewayError?e.status:400,{ok:false,code:e instanceof SendaGatewayError?e.code:"BAD_REQUEST",requestId});}
 const scope=scopeFor(body.action);
 if(!scope)return json(404,{ok:false,code:"ACTION_NOT_FOUND",requestId});
 let query,principal;try{
  query=await queryFactory();
  principal=await authorizeService({query,token:auth.slice(7),scope});
 }catch(e){return json(e instanceof SendaGatewayError?e.status:503,
  {ok:false,code:e instanceof SendaGatewayError?e.code:"AUTH_STORE_UNAVAILABLE",requestId});}
 const start=now();let data,status=200,code="OK";
 try{data=await dispatch(body.action,body.args,{env,tenantId:principal.tenantId,query,principal});}
 catch(e){status=e instanceof SendaGatewayError?e.status:503;code=e instanceof SendaGatewayError?e.code:"UPSTREAM_UNAVAILABLE";}
 try{await query("INSERT INTO senda_service_audit (tenant_id,key_suffix,action,request_id,result_code,elapsed_ms) VALUES ($1,$2,$3,$4,$5,$6)",
  [principal.tenantId,principal.keyHash.slice(-12),body.action,requestId,code,Math.min(120000,Math.max(0,Math.trunc(now()-start)))]);}
 catch{return json(503,{ok:false,code:"AUDIT_UNAVAILABLE",requestId});}
 return status===200?json(200,{ok:true,schema:"senda.services.response.v1",action:body.action,requestId,data,
  financialExecution:false}):json(status,{ok:false,code,requestId});
}