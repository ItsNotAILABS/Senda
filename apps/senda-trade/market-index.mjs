import {DatabaseSync} from "node:sqlite";
import {buildBars,extractPrints,CPMM} from "./native-tape.mjs";
import {USDC,isAddress} from "./core.mjs";
import {FRAMES,addPrint,publicBar} from "./candle-rollup.mjs";
export {FRAMES};
const sig=x=>typeof x==="string"&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(x);
const key=m=>m.pool+":"+m.mint;
export function market(m){if(!isAddress(m?.pool)||!isAddress(m?.mint)||m.pool===m.mint||m.mint===USDC)throw Error("Invalid configured market");return {pool:m.pool,mint:m.mint};}
export function openIndex(path){
 const db=new DatabaseSync(path,{timeout:5000});db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS checkpoints (market TEXT PRIMARY KEY, state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS prints (market TEXT NOT NULL, id TEXT NOT NULL, slot INTEGER NOT NULL, txindex INTEGER NOT NULL, event INTEGER NOT NULL, time INTEGER NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(market,id)); CREATE INDEX IF NOT EXISTS print_order ON prints(market,slot DESC,txindex DESC,event DESC); CREATE INDEX IF NOT EXISTS print_time ON prints(market,time,slot,txindex,event); CREATE TABLE IF NOT EXISTS candle_rollup(market TEXT NOT NULL,tf TEXT NOT NULL,t INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(market,tf,t)); CREATE TABLE IF NOT EXISTS index_schema(version INTEGER PRIMARY KEY);");
 const stateStmt=db.prepare("SELECT state FROM checkpoints WHERE market=?"),put=db.prepare("INSERT INTO checkpoints VALUES(?,?) ON CONFLICT(market) DO UPDATE SET state=excluded.state"),get=db.prepare("SELECT payload FROM prints WHERE market=? AND id=?"),insert=db.prepare("INSERT INTO prints VALUES(?,?,?,?,?,?,?)"),list=db.prepare("SELECT payload FROM prints WHERE market=? ORDER BY slot DESC,txindex DESC,event DESC LIMIT ?");
 const candleGet=db.prepare("SELECT payload FROM candle_rollup WHERE market=? AND tf=? AND t=?"),candlePut=db.prepare("INSERT INTO candle_rollup VALUES(?,?,?,?) ON CONFLICT(market,tf,t) DO UPDATE SET payload=excluded.payload"),candleList=db.prepare("SELECT payload FROM candle_rollup WHERE market=? AND tf=? AND t>=? AND t<? ORDER BY t DESC LIMIT ?");
 function rollup(m,p){for(const [tf,step] of Object.entries(FRAMES)){const t=Math.floor(p.t/step)*step,old=candleGet.get(m,tf,t);const b=addPrint(old?JSON.parse(old.payload):null,p,step);candlePut.run(m,tf,t,JSON.stringify(b));}}
 db.exec("BEGIN IMMEDIATE");try{if(!db.prepare("SELECT version FROM index_schema WHERE version=2").get()){db.exec("DELETE FROM candle_rollup");for(const row of db.prepare("SELECT market,payload FROM prints").iterate())rollup(row.market,JSON.parse(row.payload));db.exec("INSERT INTO index_schema VALUES(2)");}db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");db.close();throw e;}
 function state(m){return JSON.parse(stateStmt.get(key(m))?.state||'{"head":null,"tail":null,"pending":null,"historyExhausted":false,"updatedAt":null}');}
 return {state,commit(m,expected,next,prints){db.exec("BEGIN IMMEDIATE");try{if(JSON.stringify(state(m))!==JSON.stringify(expected))throw Error("Concurrent checkpoint update");for(const p of prints){if(p.pool!==m.pool||p.mint!==m.mint)throw Error("Cross-market print");const payload=JSON.stringify(p),prior=get.get(key(m),p.id);if(prior&&prior.payload!==payload)throw Error("Conflicting finalized print");if(!prior){insert.run(key(m),p.id,p.slot,p.index,p.event,p.t,payload);rollup(key(m),p);}}put.run(key(m),JSON.stringify(next));db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}},candles(m,tf,{from=0,to=Number.MAX_SAFE_INTEGER,limit=500}={}){if(!Object.hasOwn(FRAMES,tf)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||!Number.isInteger(limit)||limit<1||limit>1000)throw Error("Invalid candle query");const s=state(m),bars=candleList.all(key(m),tf,from,to,limit+1).map(r=>publicBar(JSON.parse(r.payload)));const more=bars.length>limit;if(more)bars.pop();bars.reverse();return {schema:"senda.candles.v1",pool:m.pool,mint:m.mint,tf,seconds:FRAMES[tf],unit:"USDC",coverage:"INDEXED_NOT_EXHAUSTIVE",bars,more,before:more?bars[0].t:null,headUpdatedAt:s.headUpdatedAt??null,catchingUp:!!s.pending,historyExhausted:s.historyExhausted};},window(m,from,to,limit=2000){if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||to-from>86400||!Number.isInteger(limit)||limit<1||limit>2000)throw Error("Invalid print window");const rows=db.prepare("SELECT payload FROM prints WHERE market=? AND time>=? AND time<? ORDER BY slot,txindex,event LIMIT ?").all(key(m),from,to,limit+1);const more=rows.length>limit;if(more)rows.pop();const s=state(m);return {pool:m.pool,mint:m.mint,from,to,prints:rows.map(r=>JSON.parse(r.payload)),more,baseDecimals:s.baseDecimals??null,coverage:"INDEXED_NOT_EXHAUSTIVE",headUpdatedAt:s.headUpdatedAt??null};},snapshot(m,tf,limit=10000){if(!Object.hasOwn(FRAMES,tf)||!Number.isInteger(limit)||limit<1||limit>10000)throw Error("Invalid query");const prints=list.all(key(m),limit).map(r=>JSON.parse(r.payload)),s=state(m);return {pool:m.pool,mint:m.mint,seconds:FRAMES[tf],prints,bars:buildBars(prints,FRAMES[tf]),archivePrints:prints.length,scanPrints:0,rejected:0,receivedAt:s.headUpdatedAt??null,checkpoint:s,coverage:"INDEXED_WINDOW_NOT_EXHAUSTIVE",source:"SENDA finalized RPC index / Raydium CPMM",unit:"USDC (not USD)"};},close(){db.close();}};
}
export async function indexPage({store,rpc,config,lane="head",limit=20,now=Date.now}){
 const m=market(config);if(!["head","history"].includes(lane)||!Number.isInteger(limit)||limit<1||limit>100)throw Error("Invalid indexing request");
 const s=store.state(m),next=structuredClone(s),cfg={commitment:"finalized"};
 if(lane==="history"&&(!s.tail||s.historyExhausted))return {state:s,prints:0};
 const genesis=await rpc("getGenesisHash",[]);if(genesis!=="5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d")throw Error("Unexpected Solana genesis");
 const [account,base,quote]=await Promise.all([rpc("getAccountInfo",[m.pool,{...cfg,encoding:"base64"}]),rpc("getTokenSupply",[m.mint,cfg]),rpc("getTokenSupply",[USDC,cfg])]);
 const decimals=base?.value?.decimals;if(account?.value?.owner!==CPMM||!Number.isInteger(decimals)||decimals<0||decimals>18||quote?.value?.decimals!==6)throw Error("Unverified market metadata");
 if(s.baseDecimals!==undefined&&s.baseDecimals!==decimals)throw Error("Mint decimals changed");next.baseDecimals=decimals;
 const before=lane==="history"?s.tail:s.pending?.before;
 const rows=await rpc("getSignaturesForAddress",[m.pool,{...cfg,limit,...(before?{before}:{})}]);
 if(!Array.isArray(rows)||rows.length>limit||rows.some(r=>!sig(r.signature)||!Number.isSafeInteger(r.slot)||r.slot<0||!Object.hasOwn(r,"err")||r.confirmationStatus&&r.confirmationStatus!=="finalized")||new Set(rows.map(r=>r.signature)).size!==rows.length||rows.some(r=>r.signature===before)||rows.some((r,i)=>i&&r.slot>rows[i-1].slot))throw Error("Invalid signature page");
 const boundary=lane==="head"&&s.head?rows.findIndex(r=>r.signature===s.head):-1;
 const work=boundary>=0?rows.slice(0,boundary):rows;
 if(lane==="head"&&s.head&&boundary<0&&!rows.length)throw Error("Prior head not found; archive gap requires operator review");
 const prints=[],blocks=new Map();
 for(const row of work){
  if(row.err!==null)continue;
  const tx=await rpc("getTransaction",[row.signature,{...cfg,encoding:"json",maxSupportedTransactionVersion: 2}]);
  if(!tx||tx.slot!==row.slot||tx.transaction?.signatures?.[0]!==row.signature||tx.meta?.err!==null||!Number.isSafeInteger(tx.blockTime))throw Error("Unresolved finalized transaction");
  const hits=extractPrints(tx,{...m,decimals,signature:row.signature,slot:row.slot,index:0});
  if(hits.length){if(!blocks.has(row.slot)){const b=await rpc("getBlock",[row.slot,{...cfg,transactionDetails:"signatures",rewards:false}]);if(!Array.isArray(b?.signatures))throw Error("Missing block ordering");blocks.set(row.slot,b.signatures);}
   const index=blocks.get(row.slot).indexOf(row.signature);if(index<0)throw Error("Missing transaction index");prints.push(...hits.map(p=>({...p,index})));}
 }
 if(lane==="history"){if(rows.length)next.tail=rows.at(-1).signature;else next.historyExhausted=true;}
 else if(!s.head){if(rows.length){next.head=rows[0].signature;next.tail=rows.at(-1).signature;}}
 else if(boundary>=0){next.head=s.pending?.target||rows[0].signature;next.pending=null;}
 else{next.pending={target:s.pending?.target||rows[0].signature,before:rows.at(-1).signature};}
 next.updatedAt=now();if(lane==="head")next.headUpdatedAt=next.updatedAt;else next.historyUpdatedAt=next.updatedAt;store.commit(m,s,next,prints);return {state:next,prints:prints.length,examined:work.length};
}
