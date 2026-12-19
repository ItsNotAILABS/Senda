/** Display math for a verified, unsigned native Devnet quote. No oracle or trade calls. */
const ONE=1_000_000n, LAMPORTS=1_000_000_000n, MAX_ORDER=100n*ONE, U64=(1n<<64n)-1n;
function exactRaw(value,max=U64){
 if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,19})$/.test(value))return null;
 const n=BigInt(value);
 return n<=max?n:null;
}
function decimals(n,base,places){
 const absolute=n<0n?-n:n;
 const whole=absolute/base, fraction=String(absolute%base).padStart(places,'0').replace(/0+$/,'');
 return (n<0n?'−':'')+whole+(fraction?'.'+fraction:'');
}
export const quoteTestUnits=n=>decimals(n,ONE,6);
export const quoteDevnetSol=n=>decimals(n,LAMPORTS,9);
export const signedTestUnits=n=>(n>0n?'+':'')+quoteTestUnits(n);

export function nativeActionTerms(action,winner){
 switch(action){
  case 'usdcToYes':return {kind:'buy',side:'YES',input:'mUSDC',output:'YES'};
  case 'usdcToNo':return {kind:'buy',side:'NO',input:'mUSDC',output:'NO'};
  case 'yesToUsdc':return {kind:'sell',side:'YES',input:'YES',output:'mUSDC'};
  case 'noToUsdc':return {kind:'sell',side:'NO',input:'NO',output:'mUSDC'};
  case 'claim':return ['yes','no'].includes(winner)?{kind:'claim',side:winner.toUpperCase(),input:winner.toUpperCase(),output:'mUSDC'}:null;
  default:return null;
 }
}
export function nativeQuoteReview(q,{winner=null,now=Date.now()}={}){
 if(!q||q.network!=='devnet'||!Number.isFinite(now)||!Number.isSafeInteger(q.expiry)||
    q.expiry<=now||q.expiry>now+30_000)return null;
 const shape=nativeActionTerms(q.action,winner);
 if(!shape||!Number.isSafeInteger(q.simulationSlot)||q.simulationSlot<1||
    !Number.isSafeInteger(q.balanceSlot)||q.balanceSlot<1||q.simulationSlot<q.balanceSlot)return null;
 const amount=exactRaw(q.amount,MAX_ORDER),expected=exactRaw(q.expected),minimum=exactRaw(q.minimum,MAX_ORDER);
 const fee=exactRaw(q.feeLamports),rent=exactRaw(q.rentLamports);
 if(amount==null||amount<=0n||expected==null||expected<=0n||minimum==null||minimum<=0n||
    fee==null||rent==null||!Number.isInteger(q.newTokenAccounts)||q.newTokenAccounts<0||q.newTokenAccounts>3||
    (q.newTokenAccounts===0&&rent!==0n))return null;
 if(shape.kind==='claim'?expected!==amount||minimum!==amount:minimum!==expected*99n/100n)return null;
 // Sponsor's pinned binary PM-AMM redeems each winning unit for one collateral unit.
 // Both mints have six decimals. Do not mix lamports into collateral P/L or imply a winning probability.
 const settlement=shape.kind==='buy'?{
  ifWinGross:expected, ifWinMinimumGross:minimum,
  ifWinNet:expected-amount, ifWinMinimumNet:minimum-amount,
  ifLoseGross:0n, ifLoseNet:-amount
 }:null;
 return {...shape,amount,expected,minimum,fee,rent,newTokenAccounts:q.newTokenAccounts,
  simulationSlot:q.simulationSlot,balanceSlot:q.balanceSlot,settlement};
}
