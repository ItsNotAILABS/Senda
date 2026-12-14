import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash,randomBytes} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer} from "node:net";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {key58,CPMM} from "./native-tape.mjs";
import {USDC} from "./core.mjs";
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
function decode(s){let n=0n;for(const ch of s)n=n*58n+BigInt(alphabet.indexOf(ch));const b=Buffer.alloc(32);for(let i=31;i>=0;i--){b[i]=Number(n&255n);n>>=8n;}return b;}
const pool=key58(Buffer.alloc(32,4)),mint=key58(Buffer.alloc(32,3)),signature="2".repeat(64),slot=123,t=1700000100;
const event=Buffer.alloc(170);createHash("sha256").update("event:SwapEvent").digest().copy(event,0,0,8);decode(pool).copy(event,8);event.writeBigUInt64LE(6000000n,56);event.writeBigUInt64LE(3000000n,64);decode(USDC).copy(event,89);decode(mint).copy(event,121);
// Child process receives controlled RPC responses only; no public RPC or wallet is used.
const fixtures={getGenesisHash:"5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",getAccountInfo:{value:{owner:CPMM}},getTokenSupply:{value:{decimals:6}},getSignaturesForAddress:[{signature,slot,err:null,confirmationStatus:"finalized"}],getTransaction:{slot,blockTime:t,transaction:{signatures:[signature]},meta:{err:null,logMessages:[`Program ${CPMM} invoke [1]`,`Program data: ${event.toString("base64")}`,`Program ${CPMM} success`]}},getBlock:{signatures:[signature]}};
const preload=`const fixtures=${JSON.stringify(fixtures)};globalThis.fetch=async(url,init)=>{if(new URL(url).hostname!=="fixture.invalid")throw Error("External RPC forbidden in integration test");const {method,params}=JSON.parse(init.body);if(method==="getSignaturesForAddress"&&params[1].before)return new Response("history unavailable",{status:503});if(!Object.hasOwn(fixtures,method))throw Error("Unexpected method");return Response.json({jsonrpc:"2.0",id:1,result:fixtures[method]});};`;
async function freePort(){const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");const p=s.address().port;await new Promise(r=>s.close(r));return p;}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
test("isolated HTTP service: authentication, real SQLite rollups, backfill failure, restart and shutdown",{timeout:15000},async()=>{
 const dir=await mkdtemp(join(tmpdir(),"senda-data-http-")),token=randomBytes(32).toString("hex"),port=await freePort();let child,logs="";
 const origin=`http://127.0.0.1:${port}`,headers={authorization:`Bearer ${token}`},query=new URLSearchParams({pool,mint,tf:"5m"});
 async function start(){logs="";child=spawn(process.execPath,["--import","data:text/javascript;base64,"+Buffer.from(preload).toString("base64"),fileURLToPath(new URL("./market-service.mjs",import.meta.url))],{env:{...process.env,NODE_OPTIONS:"",SENDA_DATA_DB:join(dir,"index.sqlite"),SENDA_DATA_MARKETS:JSON.stringify([{pool,mint}]),SENDA_DATA_TOKEN:token,SENDA_DATA_PORT:String(port),SENDA_DATA_BIND:"127.0.0.1",SENDA_SOLANA_RPC_URL:"https://fixture.invalid",SENDA_SOLANA_WS_URL:""},stdio:["ignore","pipe","pipe"]});child.stdout.on("data",b=>logs+=b);child.stderr.on("data",b=>logs+=b);for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(logs);try{const r=await fetch(origin+"/v1/markets",{headers,signal:AbortSignal.timeout(300)});const j=await r.json();if(j.markets?.[0]?.health?.historyOk===false)return j;}catch{}await delay(30);}throw Error("Service did not become ready: "+logs);}
 async function stop(){if(!child||child.exitCode!==null)return;const exited=once(child,"exit");child.kill("SIGTERM");const [code]=await exited;assert.equal(code,0,logs);}
 try{const meta=await start();assert.equal(meta.markets[0].health.ok,true);assert.equal(meta.markets[0].health.historyOk,false);assert.equal((await fetch(origin+"/v1/markets")).status,401);assert.equal((await fetch(origin+"/v1/markets",{headers,method:"POST"})).status,405);assert.equal((await fetch(origin+"/v1/candles?"+query+"&limit=0",{headers})).status,400);const candles=await (await fetch(origin+"/v1/candles?"+query,{headers})).json();assert.equal(candles.bars.length,1);assert.equal(candles.bars[0].quoteRaw,"6000000");assert.equal(candles.bars[0].o,2);assert.equal(candles.bars[0].trades,1);const prints=await (await fetch(origin+"/v1/prints?"+query+"&from="+(t-1)+"&to="+(t+1),{headers})).json();assert.equal(prints.prints.length,1);assert.equal(prints.prints[0].signature,signature);await stop();await start();const again=await (await fetch(origin+"/v1/candles?"+query,{headers})).json();assert.deepEqual(again.bars,candles.bars);await stop();}finally{if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,"exit");child.kill("SIGKILL");await exited;}await rm(dir,{recursive:true,force:true});}
});
