/**
 * Private Senda service-key administration. Not part of the public app.
 * Do not run this in CI or log the output. Store the issued token in a vault.
 * Usage: SENDA_KEY_ADMIN_CONFIRM=YES DATABASE_URL=... node services/senda-gateway/bin/key-admin.mjs issue <tenant> <comma-scopes> [days]
 *        SENDA_KEY_ADMIN_CONFIRM=YES DATABASE_URL=... node services/senda-gateway/bin/key-admin.mjs revoke <64-character-sha256>
 */
import pg from "pg";
import {setCommercialPlan} from "../commercial.mjs";
import {createServiceCredential,revokeServiceCredential} from "../provision.mjs";
async function main(){
 if(process.env.SENDA_KEY_ADMIN_CONFIRM!=="YES")throw Error("EXPLICIT_ADMIN_CONFIRMATION_REQUIRED");
 if(!process.env.DATABASE_URL?.trim())throw Error("ADMIN_DATABASE_URL_REQUIRED");
 const [operation,first,second,third]=process.argv.slice(2);
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,
  connectionTimeoutMillis:4000,statement_timeout:8000});
 const query=async(text,params)=> (await pool.query(text,params)).rows;
 try{
  if(operation==="plan"){
   if(!["active","suspended"].includes(third))throw Error("INVALID_PLAN_STATE");
   const result=await setCommercialPlan(query,{tenantId:first,monthlyLimit:Number(second),active:third==="active"});
   process.stdout.write(JSON.stringify(result)+"\n");
  }else if(operation==="issue"){
   const days=Number(third??"7");
   if(!Number.isSafeInteger(days)||days<1||days>90)throw Error("INVALID_EXPIRY");
   const expiresAt=new Date(Date.now()+days*86400000).toISOString();
   const result=await createServiceCredential(query,{
    tenantId:first,label:"operator-issued",scopes:String(second??"").split(","),expiresAt
   });
   // One-time display through a secure operator terminal; do not redirect stdout to logs.
   process.stdout.write(JSON.stringify(result)+"\n");
  }else if(operation==="revoke"){
   const result=await revokeServiceCredential(query,first);
   process.stdout.write(JSON.stringify(result)+"\n");
  }else throw Error("USAGE_PLAN_ISSUE_OR_REVOKE");
 }finally{await pool.end();}
}
main().catch(error=>{
 process.stderr.write("Senda service-key administration: "+
  String(error?.message??"ERROR").replace(/[^A-Za-z0-9_]/g,"_").slice(0,80)+"\n");
 process.exitCode=1;
});