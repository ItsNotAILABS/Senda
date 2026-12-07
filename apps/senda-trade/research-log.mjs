import {createHash,randomUUID} from "node:crypto";
import {appendFile,mkdir,readFile,stat} from "node:fs/promises";
import {join} from "node:path";
export function hash(value){return createHash("sha256").update(JSON.stringify(value)).digest("hex");}
export function logReceipt(kind,context,result,now=Date.now()){
  if(!["backtest","advisor"].includes(kind))throw Error("Invalid receipt kind");
  const record={version:1,id:randomUUID(),kind,createdAt:now,context,result};
  return {...record,digest:hash(record)};
}
export function verifyReceipt(row){if(!row||typeof row!=="object")return false;const {digest,...body}=row;return typeof digest==="string"&&hash(body)===digest;}
export function researchLog(dir){
  const file=join(dir,"research.jsonl");let queue=Promise.resolve();
  async function read(){
    try{const size=(await stat(file)).size;if(size>16*1024*1024)throw Error("Research archive full; export/archive manually");const rows=(await readFile(file,"utf8")).trim().split("\n").filter(Boolean).map(JSON.parse);if(!rows.every(verifyReceipt))throw Error("Research receipt integrity check failed");return rows;}
    catch(e){if(e.code==="ENOENT")return [];throw e;}
  }
  return {append(row){const job=queue.then(async()=>{if(!verifyReceipt(row))throw Error("Invalid receipt");await mkdir(dir,{recursive:true,mode:0o700});await read();const line=JSON.stringify(row)+"\n";let size=0;try{size=(await stat(file)).size;}catch(e){if(e.code!=="ENOENT")throw e;}if(size+Buffer.byteLength(line)>16*1024*1024)throw Error("Research archive full");await appendFile(file,line,{encoding:"utf8",mode:0o600,flush:true});return row;});queue=job.catch(()=>{});return job;},async recent(){await queue;return (await read()).slice(-20).reverse();}};
}
