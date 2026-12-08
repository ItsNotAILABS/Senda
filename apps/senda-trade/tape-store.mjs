import {mkdir,readFile,writeFile,rename,stat} from "node:fs/promises";
import {join} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {buildBars} from "./native-tape.mjs";
import {isAddress} from "./core.mjs";
const digest=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const MAX=10000;
export async function archiveSample(dir,sample){
 if(!isAddress(sample.pool)||!isAddress(sample.mint)||!Array.isArray(sample.prints)||sample.prints.length>10000)throw Error("Invalid tape sample");
 await mkdir(dir,{recursive:true,mode:0o700});
 const path=join(dir,sample.pool+"_"+sample.mint+".json");
 let old=[];
 try{if((await stat(path)).size>16*1024*1024)throw Error("Tape archive too large");const saved=JSON.parse(await readFile(path,"utf8"));if(saved.version!==1||saved.pool!==sample.pool||saved.mint!==sample.mint||!Array.isArray(saved.prints)||saved.digest!==digest(saved.prints))throw Error("Tape archive integrity failure");old=saved.prints;}catch(e){if(e.code!=="ENOENT")throw e;}
 const events=new Map();
 for(const p of [...old,...sample.prints]){
  if(p.pool!==sample.pool||p.mint!==sample.mint)throw Error("Cross-market tape contamination");
  const prior=events.get(p.id);
  if(prior&&digest(prior)!==digest(p))throw Error("Conflicting finalized print");
  events.set(p.id,p);
 }
 const prints=[...events.values()].sort((a,b)=>b.slot-a.slot||b.index-a.index||b.event-a.event).slice(0,MAX);
 const record={version:1,pool:sample.pool,mint:sample.mint,prints,digest:digest(prints)};
 const bars=buildBars(prints,sample.seconds);
 const temp=path+"."+randomUUID()+".tmp";
 await writeFile(temp,JSON.stringify(record),{mode:0o600,flag:"wx",flush:true});await rename(temp,path);
 return {...sample,prints,bars,scanPrints:sample.prints.length,archivePrints:prints.length,archiveDigest:record.digest,coverage:"ACCUMULATED_INCOMPLETE_SAMPLE"};
}
