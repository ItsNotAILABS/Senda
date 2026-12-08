import {randomBytes,createHash} from "node:crypto";
import pg from "pg";
import {ACTIONS} from "../registry.mjs";
/**
 * One-off operator-only command, never imported by HTTP routes or browser.
 * ADMIN DATABASE_URL must be available only in private administration context.
 * Examples:
 *   node services/senda-gateway/bin/key-admin.mjs issue senda-core catalog:read,events:read 30
 *   node services/senda-gateway/bin/key-admin.mjs revoke <64-hex-sha256>
 */
const validId=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(s);
async function main(){
 const [operation,first,second,third]=process.argv.slice(2);
 if(!process.env.DATABASE_URL?.trim())throw Error("ADMIN_DATABASE_URL_REQUIRED");
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,
  connectionTimeoutMillis:4000,statement_timeout:8000});
 try{
  if(operation==="issue"){
   if(!validId(first))throw Error("INVALID_TENANT");
   const scopes=String(second??"").split(",");
   const allowed=new Set(Object.values(ACTIONS).map(x=>x.scope));
   if(scopes.length<1||scopes.length>10||scopes.some(x=>!allowed.has(x))||
     new Set(scopes).size!==scopes.length)throw Error("INVALID_SCOPES");
   const days=Number(third??"7");
   if(!Number.isSafeInteger(days)||days<1||days>90)throw Error("INVALID_EXPIRY");
   const secret=randomBytes(36).toString("base64url");
   const hash=createHash("sha256").update(secret).digest("hex");
   await pool.query(
    "INSERT INTO senda_service_credentials (key_sha256,tenant_id,label,scopes,expires_at) "+
    "VALUES ($1,$2,$3,$4,now()+($5::integer*interval '1 day'))",
    [hash,first,"operator-issued",scopes,days]
   );
   // Only printed once, never in audit/logs. Operator should deliver via secure vault.
   process.stdout.write(JSON.stringify({tenant:first,token:secret,keySha256:hash,scopes,expiresDays:days})+"\n");
  }else if(operation==="revoke"){
   if(!/^[a-f0-9]{64}$/.test(first??""))throw Error("INVALID_KEY_HASH");
   const result=await pool.query(
    "UPDATE senda_service_credentials SET revoked_at=now() WHERE key_sha256=$1 AND revoked_at IS NULL",
    [first]
   );
   process.stdout.write(JSON.stringify({revoked:result.rowCount===1})+"\n");
  }else throw Error("USAGE_ISSUE_OR_REVOKE");
 }finally{await pool.end();}
}
main().catch(error=>{
 process.stderr.write("Senda key administration: "+String(error?.message??"ERROR").replace(/[^A-Z0-9_]/gi,"_").slice(0,80)+"\n");
 process.exitCode=1;
});
