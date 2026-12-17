/**
 * Senda service-to-service SDK. Run on trusted application servers, not in
 * browser bundles. It only calls /api/services and cannot broadcast funds.
 */
const ACTIONS=Object.freeze([
 "protocol.exchange.verify","protocol.exchange.request","protocol.exchange.payment",
 "payments.invoice.create","payments.invoice.get","payments.invoice.reconcile",
 "compute.verify","markets.perps",
 "wallet.balance","payments.usdc.verify","global.corridors","markets.paths","treasury.allocate","compute.releases","risk.exposure",
 "finance.calculate","usage.current","markets.quote","catalog.list","liquify.markets","liquify.rails","liquify.compare","cyber.compare",
 "events.markets","events.market","parralax.research",
 "payments.usdc.request","agents.capabilities"
]);
export function createSendaServicesClient({
 origin,serviceToken,fetchImpl=globalThis.fetch,timeoutMs=10000,allowLocal=false
}={}){
 if(typeof origin!=="string")throw Error("SENDA_SERVICE_ORIGIN_REQUIRED");
 let url;
 try{url=new URL(origin);}catch{throw Error("SENDA_SERVICE_ORIGIN_INVALID");}
 const local=allowLocal&&url.protocol==="http:"&&["127.0.0.1","localhost"].includes(url.hostname);
 if((url.protocol!=="https:"&&!local)||url.username||url.password||url.search||url.hash||
    url.pathname!=="/")throw Error("SENDA_SERVICE_ORIGIN_INVALID");
 if(typeof serviceToken!=="string"||!/^[A-Za-z0-9_-]{32,256}$/.test(serviceToken))
  throw Error("SENDA_SERVICE_TOKEN_REQUIRED");
 if(typeof fetchImpl!=="function"||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>30000)
  throw Error("SENDA_SERVICE_CLIENT_INVALID");
 const endpoint=new URL("/api/services",url).toString();
 async function call(action,args={}){
  if(!ACTIONS.includes(action))throw Error("SENDA_ACTION_NOT_ALLOWED");
  if(!args||typeof args!=="object"||Array.isArray(args))throw Error("SENDA_ARGS_INVALID");
  const result=await fetchImpl(endpoint,{
   method:"POST",headers:{"content-type":"application/json",accept:"application/json",
    authorization:"Bearer "+serviceToken},
   body:JSON.stringify({action,args}),redirect:"error",cache:"no-store",
   signal:AbortSignal.timeout(timeoutMs)
  });
  let data;try{data=await result.json();}catch{throw Error("SENDA_RESPONSE_INVALID");}
  if(!result.ok||data?.ok!==true){
   const code=typeof data?.code==="string"&&/^[A-Z0-9_]{2,60}$/.test(data.code)?
    data.code:"SENDA_SERVICE_UNAVAILABLE";
   const error=new Error(code);error.status=result.status;throw error;
  }
  if(data.schema!=="senda.services.response.v1"||data.action!==action||
     data.financialExecution!==false)throw Error("SENDA_RESPONSE_CONTRACT_MISMATCH");
  return data.data;
 }
 return Object.freeze({
  call,
  verifyExchange:packet=>call("protocol.exchange.verify",{packet}),
  prepareExchangePayment:packet=>call("protocol.exchange.request",{packet}),
  verifyExchangePayment:(packet,signature)=>call("protocol.exchange.payment",{packet,signature}),
  createInvoice:args=>call('payments.invoice.create',args),
  invoice:invoiceId=>call('payments.invoice.get',{invoiceId}),
  reconcileInvoice:(invoiceId,signature)=>call('payments.invoice.reconcile',{invoiceId,signature}),
  verifyArtifact:args=>call('compute.verify',args),
  perpDepth:coin=>call('markets.perps',{coin}),
  walletBalance:address=>call('wallet.balance',{address}),
  verifyUsdc:args=>call('payments.usdc.verify',args),
  corridors:marketId=>call('global.corridors',{marketId}),
  paths:()=>call('markets.paths'),
  allocate:args=>call('treasury.allocate',args),
  releases:()=>call('compute.releases'),
  exposure:args=>call('risk.exposure',args),
  calculate:(calculation,input)=>call("finance.calculate",{calculation,input}),
  usage:()=>call("usage.current"),
  quote:(network,quote)=>call("markets.quote",{network,quote}),
  catalog:()=>call("catalog.list"),
  markets:(args={})=>call("liquify.markets",args),
  rails:marketId=>call("liquify.rails",{marketId}),
  compare:(inputMint,outputMint,amountRaw)=>call("liquify.compare",{inputMint,outputMint,amountRaw}),
  cyberCompare:args=>call("cyber.compare",args),
  events:(args={})=>call("events.markets",args),
  event:ticker=>call("events.market",{ticker}),
  research:(requestId,instrument,horizon="1d")=>call("parralax.research",{requestId,instrument,horizon}),
  prepareUsdc:(to,cents,memo="")=>call("payments.usdc.request",{to,cents,memo}),
  agentCapabilities:()=>call("agents.capabilities")
 });
}
