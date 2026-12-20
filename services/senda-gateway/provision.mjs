/**
 * Operator-only provisioning for Senda service-to-service credentials.
 * This is NOT an API route. Run on a secure host with a restricted Postgres role.
 * No key is ever committed, written to disk, or available to browser code.
 */
import {randomBytes,createHash} from "node:crypto";
import {ACTIONS} from "./registry.mjs";
const ID=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const SCOPES=new Set(Object.values(ACTIONS).map(a=>a.scope));
export const SERVICE_SCOPES=Object.freeze([...SCOPES]);
export function validateProvisioning({tenantId,label,scopes,expiresAt}={}){
 if(typeof tenantId!=="string"||!ID.test(tenantId))throw Error("INVALID_TENANT_ID");
 if(typeof label!=="string"||!label.trim()||label.length>100)throw Error("INVALID_SERVICE_LABEL");
 if(!Array.isArray(scopes)||scopes.length<1||scopes.length>20||
    scopes.some(s=>typeof s!=="string"||!SCOPES.has(s))||
    new Set(scopes).size!==scopes.length)throw Error("INVALID_SCOPES");
 let expiry=null;
 if(expiresAt!==undefined&&expiresAt!==null){
  if(typeof expiresAt!=="string"||!Number.isFinite(Date.parse(expiresAt))||
      Date.parse(expiresAt)<=Date.now())throw Error("INVALID_EXPIRY");
  expiry=new Date(expiresAt).toISOString();
 }
 return {tenantId,label:label.trim(),scopes:[...scopes],expiresAt:expiry};
}
export async function createServiceCredential(query,input,{generate=()=>randomBytes(36).toString("base64url")}={}){
 if(typeof query!=="function")throw Error("PRIVATE_DB_QUERY_REQUIRED");
 const row=validateProvisioning(input);
 const token=generate();
 if(typeof token!=="string"||!/^[A-Za-z0-9_-]{32,256}$/.test(token))
  throw Error("KEY_GENERATION_FAILED");
 const hash=createHash("sha256").update(token).digest("hex");
 await query("INSERT INTO senda_service_credentials (key_sha256,tenant_id,label,scopes,expires_at) VALUES ($1,$2,$3,$4,$5)",
  [hash,row.tenantId,row.label,row.scopes,row.expiresAt]);
 return {token,tenantId:row.tenantId,scopes:row.scopes,expiresAt:row.expiresAt,
  warning:"Store this key in a managed secret vault. It will not be recoverable from the database."};
}
export async function revokeServiceCredential(query,tokenHash){
 if(typeof query!=="function"||typeof tokenHash!=="string"||!/^[a-f0-9]{64}$/.test(tokenHash))
  throw Error("INVALID_REVOKE_REQUEST");
 const rows=await query("UPDATE senda_service_credentials SET revoked_at=now() WHERE key_sha256=$1 AND revoked_at IS NULL RETURNING key_sha256",[tokenHash]);
 return {revoked:rows?.length===1};
}
