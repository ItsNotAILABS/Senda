/** Jupiter research agent: deterministic route proposals, never signs or sends. */
const ADDRESS=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RAW=/^[1-9][0-9]{0,19}$/;
export function planJupiterAction(comparison,settings={},now=Date.now()){
 const guard={action:"do-not-sign",requiresOwnerWallet:true,executionAuthorized:false,network:"mainnet-beta",
  quoteOnly:true};
 if(!comparison||comparison.schema!=="senda.liquify.compare.v2"||
  comparison.executionEnabled!==false||!ADDRESS.test(comparison.inputMint||"")||
  !ADDRESS.test(comparison.outputMint||"")||comparison.inputMint===comparison.outputMint||
  !RAW.test(comparison.amount||"")||!Array.isArray(comparison.routes)||
  comparison.routes.length>12||!Number.isInteger(settings.slippageBps??50)||
  (settings.slippageBps??50)<1||(settings.slippageBps??50)>100)
  throw Error("INVALID_JUPITER_AGENT_INPUT");
 const fresh=comparison.routes.filter(x=>{
  const time=Date.parse(x.observedAt||"");
  return x.state==="indicative-quote"&&x.inputMint===comparison.inputMint&&
   x.outputMint===comparison.outputMint&&x.inAmount===comparison.amount&&
   typeof x.outAmount==="string"&&RAW.test(x.outAmount)&&
   Number.isFinite(time)&&time<=now+2000&&now-time<=15000&&
   x.cacheAgeMs>=0&&x.cacheAgeMs<=3000;
 });
 fresh.sort((a,b)=>{const d=BigInt(a.outAmount)-BigInt(b.outAmount);
   return d<0n?1:d>0n?-1:String(a.venue).localeCompare(String(b.venue));});
 if(!fresh.length)return {...guard,decision:"NO_FRESH_LIQUIDITY",venuesChecked:comparison.routes.length,
  proposedRoute:null,reasons:["No fresh eligible liquidity quote. Nothing can be signed."]};
 const primary=fresh[0];
 return {...guard,decision:"REQUOTE_REQUIRED",venuesChecked:comparison.routes.length,
  proposedRoute:{venue:primary.venue,router:primary.router,outAmountRaw:primary.outAmount,
    observedAt:primary.observedAt},slippageBps:settings.slippageBps??50,
  alternatives:fresh.slice(1,4).map(x=>({venue:x.venue,outAmountRaw:x.outAmount})),
  reasons:["Research-only indicative quote, not executable liquidity.",
    "Require fresh Jupiter /order, wallet authorization, fees and slippage review.",
    "Higher raw output alone does not prove lower all-in cost or a confirmed fill."]};
}
