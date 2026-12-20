// Node 22.13+; one durable inbox per merchant tenant. No keys are stored in SQLite.
import {DatabaseSync} from 'node:sqlite';
import {createSendaServicesClient} from '../sdk/client.mjs';
import {pathToFileURL} from 'node:url';
const validId=s=>typeof s==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(s)&&BigInt(s)<=9223372036854775807n;
export function openMerchantInbox(path,tenant){
 if(typeof tenant!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(tenant))throw Error('INVALID_TENANT_LABEL');
 const db=new DatabaseSync(path);
 try{
  db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS identity(id INTEGER PRIMARY KEY CHECK(id=1),tenant TEXT NOT NULL,cursor TEXT NOT NULL); CREATE TABLE IF NOT EXISTS events(event_id TEXT PRIMARY KEY,signature TEXT NOT NULL UNIQUE,payload TEXT NOT NULL)");
  db.prepare("INSERT OR IGNORE INTO identity VALUES(1,?,'0')").run(tenant);
  const identity=()=>db.prepare('SELECT tenant,cursor FROM identity WHERE id=1').get();
  if(identity().tenant!==tenant)throw Error('INBOX_TENANT_MISMATCH');
  const insert=db.prepare('INSERT INTO events VALUES(?,?,?)');
  return {
   cursor:()=>identity().cursor,
   count:()=>db.prepare('SELECT count(*) AS n FROM events').get().n,
   ingest(after,page){
    if(!validId(after)||!page||!Array.isArray(page.items)||page.items.length>100||!validId(page.nextCursor)||page.financialExecution!==false)throw Error('INVALID_EVENT_PAGE');
    let cursor=after;
    for(const e of page.items){
     if(!validId(e?.eventId)||BigInt(e.eventId)!==BigInt(cursor)+1n||e.type!=='invoice.reconciled'||e.network!=='solana-mainnet'||e.asset!=='USDC'||typeof e.signature!=='string'||!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(e.signature)||typeof e.invoiceId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{7,79}$/.test(e.invoiceId)||!Number.isSafeInteger(e.cents)||e.cents<1||e.cents>1000000)throw Error('INVALID_EVENT');
     cursor=e.eventId;
    }
    if(cursor!==page.nextCursor)throw Error('INVALID_EVENT_CURSOR');
    db.exec('BEGIN IMMEDIATE');
    try{
     if(identity().cursor!==after)throw Error('INBOX_CURSOR_CHANGED');
     for(const e of page.items)insert.run(e.eventId,e.signature,JSON.stringify(e));
     db.prepare('UPDATE identity SET cursor=? WHERE id=1').run(cursor);
     db.exec('COMMIT');
     return {received:page.items.length,cursor};
    }catch(e){db.exec('ROLLBACK');throw e;}
   },
   close:()=>db.close()
  };
 }catch(e){db.close();throw e;}
}
export async function catchUp(inbox,client,{maxPages=20,limit=50}={}){
 if(!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>100||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('INVALID_POLL_LIMIT');
 let received=0;
 for(let i=0;i<maxPages;i++){
  const after=inbox.cursor(),page=await client.paymentEvents({after,limit});
  const result=inbox.ingest(after,page);received+=result.received;
  if(!page.mayHaveMore||!result.received)return {received,cursor:result.cursor,caughtUp:true};
 }
 return {received,cursor:inbox.cursor(),caughtUp:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {SENDA_SERVICE_ORIGIN:origin,SENDA_SERVICE_TOKEN:serviceToken,SENDA_MERCHANT_TENANT:tenant,SENDA_INBOX_PATH:path}=process.env;
 if(!path)throw Error('SENDA_INBOX_PATH_REQUIRED');
 const client=createSendaServicesClient({origin,serviceToken}),inbox=openMerchantInbox(path,tenant);
 try{console.log(JSON.stringify(await catchUp(inbox,client)));}finally{inbox.close();}
}
