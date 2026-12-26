const ONE=1_000_000n,DEN=100n;
function decimal(raw,places,max){
 if(typeof raw!=='string'||raw.length>18||!/^\d+(?:\.\d+)?$/.test(raw))return null;
 const [whole, frac='']=raw.split('.');
 if(frac.length>places)return null;
 const n=BigInt(whole)*10n**BigInt(places)+BigInt(frac.padEnd(places,'0'));
 return n<=max?n:null;
}
const dollars=s=>decimal(s,6,1_000_000n*ONE);
const cents=s=>decimal(s,4,ONE);
export function scenario({amount,entry,entryFee='',mode='budget',exit='',exitFee='',exitPercent='100',payout='100',alternative=''}){
 const p=cents(entry),paidFee=entryFee===''?0n:dollars(entryFee),settle=cents(payout);
 if(p===null||p<=0n||settle===null||settle<=0n||paidFee===null||!['budget','contracts'].includes(mode))return {ok:false,reason:'Enter a valid entry price, payout and fee.'};
 const total=mode==='budget'?dollars(amount):decimal(amount,0,100_000n);
 if(total===null||total<=0n)return {ok:false,reason:'Enter a positive amount.'};
 const q=mode==='budget'?(total>paidFee?(total-paidFee)/p:0n):total;
 if(q<1n||q>100_000n)return {ok:false,reason:'Use an amount for 1–100,000 whole contracts after entry fees.'};
 const cost=q*p+paidFee,win=q*settle, loss=-cost;
 const alternate=alternative===''?null:cents(alternative);
 if(alternative!==''&&alternate===null)return {ok:false,reason:'Use a hypothetical alternative payout between 0 and 100¢.'};
 const out={ok:true,alternative:alternate===null?null:{payout:alternate,gross:q*alternate,net:q*alternate-cost},quantity:q,cost,unused:mode==='budget'?total-cost:null,win,winNet:win-cost,loss,entryFee:paidFee,exit:null,exitError:null};
 if(exit==='')return out;
 const sell=cents(exit),sellFee=exitFee===''?0n:dollars(exitFee),fraction=decimal(exitPercent,0,DEN);
 if(sell===null||sell<=0n||sell>=ONE||sellFee===null||fraction===null||fraction<1n)return {...out,exitError:'Use 0 < exit price < 100¢ and a valid fee and percentage.'};
 const sold=q*fraction/DEN;
 if(sold<1n)return {...out,exitError:'That percentage sells less than one whole contract.'};
 const proceeds=sold*sell-sellFee;
 // Allocate entry fees by quantity; round the sold lot basis up to one micro-dollar.
 const soldBasis=(cost*sold+q-1n)/q,remaining=q-sold;
 const breakEven=(soldBasis+sellFee+sold-1n)/sold;
 return {...out,alternative:out.alternative?{...out.alternative,afterExitNet:proceeds+remaining*alternate-cost}:null,exit:{sold,remaining,proceeds,net:proceeds-soldBasis,breakEven,ifRestWins:proceeds+remaining*settle-cost,ifRestLoses:proceeds-cost}};
}
export function formatMoney(n){const neg=n<0n,abs=neg?-n:n;if(abs>0n&&abs<10_000n)return (neg?'−':'')+'<$0.01';return (neg?'−':'')+new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(abs)/1e6);}
export const formatCents=n=>(Number(n)/10000).toLocaleString('en-US',{maximumFractionDigits:4})+'¢';
