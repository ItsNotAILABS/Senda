#!/usr/bin/env node
/**
 * Read-only live Jupiter Swap V2 market research agent.
 * Requires JUPITER_API_KEY in the environment. Never asks for a taker,
 * never prepares a wallet transaction, never signs, broadcasts or trades.
 * CLI: JUPITER_API_KEY=... node scripts/jupiter_quote_agent.mjs INPUT_MINT OUTPUT_MINT RAW_AMOUNT
 */
import {pathToFileURL} from 'node:url';
const ADDRESS=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RAW=/^[1-9][0-9]{0,19}$/;
const U64=(1n<<64n)-1n;
const API_ORIGIN='https://api.jup.ag/swap/v2/order';
const TIMEOUT_MS=10000;

export function validateResearchRequest(input){
  if(!input||!ADDRESS.test(input.inputMint||'')||!ADDRESS.test(input.outputMint||'')||
    input.inputMint===input.outputMint||!RAW.test(input.amount||'')||BigInt(input.amount)>U64)
    throw Error('JUPITER_AGENT_INVALID_REQUEST');
  return input;
}

export function validateResearchResponse(body,input,now=Date.now()){
  validateResearchRequest(input);
  if(!body||typeof body!=='object'||
    typeof body.outAmount!=='string'||!RAW.test(body.outAmount)||BigInt(body.outAmount)>U64||
    (body.inAmount!=null&&body.inAmount!==input.amount)||
    (body.inputMint!=null&&body.inputMint!==input.inputMint)||
    (body.outputMint!=null&&body.outputMint!==input.outputMint)||
    (body.transaction!=null&&body.transaction!=='')||
    (body.feeBps!=null&&(!Number.isInteger(body.feeBps)||body.feeBps<0||body.feeBps>10000)))
    throw Error('JUPITER_AGENT_PROVIDER_RESPONSE_REJECTED');
  const route=typeof body.router==='string'&&body.router.length<90?body.router:'unidentified';
  return Object.freeze({
    state:'LIVE_INDICATIVE_PROVIDER_QUOTE',
    network:'solana-mainnet',
    source:API_ORIGIN,
    observedAt:new Date(now).toISOString(),
    inputMint:input.inputMint,outputMint:input.outputMint,inputRaw:input.amount,
    outputRaw:body.outAmount,router:route,
    feeBps:Number.isInteger(body.feeBps)?body.feeBps:null,
    minimumReceivedRaw:null,
    quoteOnly:true,canSign:false,canExecute:false,signature:null,
    requiredNextAction:'Get fresh wallet-bound order and explicitly approve in wallet.',
    note:'A live quote is not liquidity proof, a trade, a final fee calculation, or a settled transaction.'
  });
}

export async function queryJupiterQuote(input,{apiKey=process.env.JUPITER_API_KEY,fetchFn=fetch,now=Date.now()}={}){
  validateResearchRequest(input);
  if(typeof apiKey!=='string'||apiKey.length<10)throw Error('JUPITER_AGENT_API_KEY_MISSING');
  const endpoint=new URL(API_ORIGIN);
  // No taker means Jupiter cannot return a wallet-signed transaction.
  endpoint.search=new URLSearchParams({inputMint:input.inputMint,outputMint:input.outputMint,amount:input.amount}).toString();
  const response=await fetchFn(endpoint.toString(),{
    method:'GET',redirect:'error',
    headers:{accept:'application/json','x-api-key':apiKey},
    signal:AbortSignal.timeout(TIMEOUT_MS)
  });
  if(!response.ok)throw Error(response.status===429?'JUPITER_AGENT_RATE_LIMITED':'JUPITER_AGENT_PROVIDER_UNAVAILABLE');
  const payload=await response.text();
  if(payload.length>40000)throw Error('JUPITER_AGENT_OVERSIZED_RESPONSE');
  let body;
  try{body=JSON.parse(payload);}catch{throw Error('JUPITER_AGENT_INVALID_RESPONSE_JSON');}
  return validateResearchResponse(body,input,now);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [inputMint,outputMint,amount]=process.argv.slice(2);
  queryJupiterQuote({inputMint,outputMint,amount}).then(result=>{
    process.stdout.write(JSON.stringify(result,null,2)+'\n');
  }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
