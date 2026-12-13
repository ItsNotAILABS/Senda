import {createWakeLoop,connectWakeSocket} from "./market-wake.mjs";
import {createServer} from "node:http";
import {timingSafeEqual} from "node:crypto";
import {mkdir} from "node:fs/promises";
import {dirname} from "node:path";
import {market,openIndex,indexPage,FRAMES} from "./market-index.mjs";
const token=process.env.SENDA_DATA_TOKEN||"";
if(token.length<32)throw Error("SENDA_DATA_TOKEN must have at least 32 characters");
const configured=JSON.parse(process.env.SENDA_DATA_MARKETS||"[]");
if(!Array.isArray(configured)||!configured.length||configured.length>20)throw Error("Configure 1–20 markets as JSON");
const markets=configured.map(market),ids=new Map(markets.map(m=>[m.pool+":"+m.mint,m]));
if(ids.size!==markets.length)throw Error("Duplicate markets");
const endpoint=new URL(process.env.SENDA_SOLANA_RPC_URL||"https://api.mainnet-beta.solana.com");
if(endpoint.protocol!=="https:"||endpoint.username||endpoint.password)throw Error("HTTPS RPC required");
const path=process.env.SENDA_DATA_DB||"./data/senda-market.sqlite";await mkdir(dirname(path),{recursive:true,mode:0o700});
const store=openIndex(path);let closing=false,stream=null,streamState="polling";const health=new Map();
const rpc=async(method,params)=>{const r=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),redirect:"error",signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error("RPC HTTP "+r.status);const text=await r.text();if(text.length>16000000)throw Error("RPC response too large");const j=JSON.parse(text);if(j.error||j.id!==1||!Object.hasOwn(j,"result"))throw Error("RPC "+method+" failed");return j.result;};
async function cycle(){for(const m of markets){if(closing)break;const id=m.pool+":"+m.mint;try{const h=await indexPage({store,rpc,config:m,lane:"head"});if(!h.state.pending&&!closing)await indexPage({store,rpc,config:m,lane:"history"});health.set(id,{ok:true,at:Date.now()});}catch{health.set(id,{ok:false,at:Date.now(),error:"Index page failed; checkpoint retained"});}}}
const loop=createWakeLoop({cycle,onError:()=>console.error("Index cycle failed")});
const wsUrl=process.env.SENDA_SOLANA_WS_URL;if(wsUrl){const u=new URL(wsUrl);if(u.protocol!=="wss:"||u.username||u.password)throw Error("Invalid WebSocket endpoint");}
const auth=req=>{const a=Buffer.from(req.headers.authorization||""),b=Buffer.from("Bearer "+token);return a.length===b.length&&timingSafeEqual(a,b);};
const reply=(res,status,value)=>{res.writeHead(status,{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"});res.end(JSON.stringify(value));};
const server=createServer((req,res)=>{try{if(req.method!=="GET")return reply(res,405,{error:"Read only"});if(!auth(req))return reply(res,401,{error:"Unauthorized"});const u=new URL(req.url,"http://localhost");if(u.pathname==="/v1/markets")return reply(res,200,{streamState,markets:markets.map(m=>({...m,checkpoint:store.state(m),health:health.get(m.pool+":"+m.mint)||null}))});if(!["/v1/tape","/v1/candles","/v1/prints"].includes(u.pathname))return reply(res,404,{error:"Not found"});const m=ids.get(u.searchParams.get("pool")+":"+u.searchParams.get("mint")),tf=u.searchParams.get("tf");if(!m)return reply(res,400,{error:"Unknown market"});if(u.pathname==="/v1/prints"){const from=Number(u.searchParams.get("from")),to=Number(u.searchParams.get("to"));if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||to-from>86400)return reply(res,400,{error:"Invalid window"});return reply(res,200,store.window(m,from,to));}if(!Object.hasOwn(FRAMES,tf))return reply(res,400,{error:"Unknown timeframe"});if(u.pathname==="/v1/candles"){const from=Number(u.searchParams.get("from")??0),to=Number(u.searchParams.get("to")??Number.MAX_SAFE_INTEGER),limit=Number(u.searchParams.get("limit")??500);if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||from<0||to<=from||!Number.isInteger(limit)||limit<1||limit>1000)return reply(res,400,{error:"Invalid range"});return reply(res,200,{...store.candles(m,tf,{from,to,limit}),health:health.get(m.pool+":"+m.mint)||null});}const data=store.snapshot(m,tf,3000);return reply(res,200,{...data,health:health.get(m.pool+":"+m.mint)||null});}catch{return reply(res,500,{error:"Index unavailable"});}});
const port=Number(process.env.SENDA_DATA_PORT||8789);if(!Number.isInteger(port)||port<1024||port>65535)throw Error("Invalid port");
const host=process.env.SENDA_DATA_BIND||"127.0.0.1";if(!["127.0.0.1","0.0.0.0"].includes(host))throw Error("Invalid bind");server.listen(port,host,()=>{console.log("SENDA Data listening on "+host+":"+port);loop.start();if(wsUrl)stream=connectWakeSocket({url:wsUrl,pools:[...new Set(markets.map(m=>m.pool))],wake:loop.wake,onState:s=>{streamState=s;}});});
async function stop(){if(closing)return;closing=true;stream?.stop();server.close();await loop.stop();store.close();}
process.on("SIGINT",()=>void stop());process.on("SIGTERM",()=>void stop());
