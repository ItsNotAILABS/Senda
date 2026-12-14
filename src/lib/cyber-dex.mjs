const TOKENS=Object.freeze({WETH:"0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",USDC:"0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48",DAI:"0x6b175474e89094c44da98b954eedeac495271d0f"});
const VENUES=Object.freeze({"Uniswap V2":"0x7a250d5630b4cf539739df2c5dacb4c659f2488d","Sushi V2":"0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f"});
const u=(v,bits=256)=>{if(typeof v!=="string"||!/^[1-9][0-9]{0,77}$/.test(v)||BigInt(v)>=(1n<<BigInt(bits)))throw Error("Invalid unsigned amount");return BigInt(v);};
const count=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export function validateCyberRequest(x){
 if(!x||!Object.hasOwn(TOKENS,x.input)||!Object.hasOwn(TOKENS,x.output)||x.input===x.output||!Number.isInteger(x.slippageBps)||x.slippageBps<1||x.slippageBps>100)throw Error("Invalid Ethereum quote request");
 u(x.amount);if(x.gasPriceWei!=="auto")u(x.gasPriceWei,64);
 return {input:x.input,output:x.output,amount:x.amount,slippageBps:x.slippageBps,gasPriceWei:x.gasPriceWei};
}
export function validateCyberQuote(raw,request,now=Math.floor(Date.now()/1000)){
 const x=validateCyberRequest(request),q=raw?.baseline;
 if(!q||q.chainId!==1||q.input!==x.input||q.output!==x.output||q.amountIn!==x.amount||q.slippageBps!==x.slippageBps||raw.executable!==false||(x.gasPriceWei!=="auto"&&raw.assumedGasPriceWei!==x.gasPriceWei)||!/^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/i.test(q.block)||!/^0x[0-9a-f]{64}$/i.test(q.blockHash)||!Number.isSafeInteger(q.observedAt)||q.observedAt>now+5||q.observedAt<now-20||q.expiresAt!==q.observedAt+20||q.expiresAt<=now||!count(raw.latencyMs,20000)||!Array.isArray(raw.plans)||!raw.plans.length||raw.plans.length>7||!count(q.attempted,4)||!count(q.failed,4)||q.failed>q.attempted)throw Error("Invalid or expired Ethereum quote");
 const gasPrice=u(raw.assumedGasPriceWei,64);
 const gasSource=raw.gasSource??"caller-assumption";
 if(gasSource!==(x.gasPriceWei==="auto"?"eth_gasPrice":"caller-assumption"))throw Error("Gas source mismatch");
 const plans=raw.plans.map(p=>{
  if(!Array.isArray(p.legs)||p.legs.length<1||p.legs.length>2)throw Error("Invalid route legs");
  let input=0n,out=0n,min=0n;const seen=new Set();
  const legs=p.legs.map(l=>{
   if(!Object.hasOwn(VENUES,l.venue)||l.router!==VENUES[l.venue]||seen.has(l.venue)||!Array.isArray(l.path)||l.path.length<2||l.path.length>3||l.path[0]!==TOKENS[x.input]||l.path.at(-1)!==TOKENS[x.output]||new Set(l.path).size!==l.path.length||l.path.some(a=>!Object.values(TOKENS).includes(a))||(p.legs.length===2&&l.path.length!==2))throw Error("Unknown venue or asset path");
   seen.add(l.venue);const a=u(l.amountIn),b=u(l.amountOut),m=u(l.minOut);
   if(m!==b*BigInt(10000-x.slippageBps)/10000n)throw Error("Minimum output mismatch");
   input+=a;out+=b;min+=m;
   return {venue:l.venue,router:l.router,path:l.path,amountIn:l.amountIn,amountOut:l.amountOut,minOut:l.minOut};
  });
  if(input!==u(x.amount)||out!==u(p.amountOut)||min!==u(p.minOut))throw Error("Route conservation failed");
  const gas=p.legs.length===2?340000:150000+(p.legs[0].path.length-2)*65000;
  if(p.estimatedGasUnits!==gas||u(p.estimatedGasCostWei)!==BigInt(gas)*gasPrice)throw Error("Gas estimate mismatch");
  const net=out-BigInt(p.estimatedGasCostWei);
  if(x.output==="WETH"&&p.estimatedNetWeth!==net.toString())throw Error("Net output mismatch");
  return {legs,amountOut:p.amountOut,minOut:p.minOut,estimatedGasUnits:gas,estimatedGasCostWei:p.estimatedGasCostWei,...(x.output==="WETH"?{estimatedNetWeth:net.toString()}:{})};
 });
 plans.sort((a,b)=>{const left=BigInt(a.estimatedNetWeth??a.amountOut),right=BigInt(b.estimatedNetWeth??b.amountOut);return left>right?-1:left<right?1:0;});
 const best=(rows,field)=>rows.reduce((a,p)=>{const v=p[field];return v===undefined?a:a===null||BigInt(v)>a?BigInt(v):a;},null);
 const singles=plans.filter(p=>p.legs.length===1),splits=plans.filter(p=>p.legs.length===2);
 const a=best(singles,"amountOut"),b=best(splits,"amountOut"),an=best(singles,"estimatedNetWeth"),bn=best(splits,"estimatedNetWeth");
 const analytics={singlePlans:singles.length,splitPlans:splits.length,bestSingleGross:a?.toString()??null,bestSplitGross:b?.toString()??null,grossDelta:a!==null&&b!==null?(b-a).toString():null,grossDeltaBps:a!==null&&b!==null?((b-a)*10000n/a).toString():null,netDeltaWeth:an!==null&&bn!==null?(bn-an).toString():null};
 return {analytics,schema:"senda.cyber.quote.v1",chainId:1,input:x.input,output:x.output,amountIn:x.amount,block:q.block,blockHash:q.blockHash,observedAt:q.observedAt,expiresAt:q.expiresAt,latencyMs:raw.latencyMs,gasPriceWei:gasPrice.toString(),gasSource,ranking:x.output==="WETH"?"estimated net WETH":"gross output; gas separate",plans,executionEnabled:false};
}
export async function fetchCyberQuote(input,{env=process.env,request=fetch,now=()=>Math.floor(Date.now()/1000)}={}){
 const x=validateCyberRequest(input);
 if(env.SENDA_CYBER_ENABLED!=="true"||!env.SENDA_CYBER_ORIGIN||!env.SENDA_CYBER_KEY)throw Error("CYBER quote service not configured");
 const origin=new URL(env.SENDA_CYBER_ORIGIN);
 if(origin.protocol!=="https:"||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=="/"||origin.port)throw Error("Unsafe CYBER origin");
 const endpoint=new URL("/v1/split",origin);
 endpoint.search=new URLSearchParams({...x,slippageBps:String(x.slippageBps)}).toString();
 const response=await request(endpoint,{headers:{"accept":"application/json","X-Cyber-Key":env.SENDA_CYBER_KEY},signal:AbortSignal.timeout(8000),redirect:"error"});
 if(!response.ok||!response.body)throw Error("CYBER quote unavailable");
 const reader=response.body.getReader();let size=0;const chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)throw Error("CYBER response too large");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const body=Buffer.concat(chunks).toString("utf8");
 return validateCyberQuote(JSON.parse(body),x,now());
}
