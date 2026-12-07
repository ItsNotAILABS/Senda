// Internal spot matching kernel. Integer price ticks represent quote units per base lot.
// No deposits, withdrawals, wallet authority, public endpoint or actual funds.
const MAX=10n**24n;
function qty(s){if(typeof s!=="string"||!/^\d{1,24}$/.test(s)||BigInt(s)<=0n)throw Error("Invalid integer lots/ticks");return BigInt(s);}
function ident(s){if(typeof s!=="string"||!/^[a-zA-Z0-9_-]{1,64}$/.test(s))throw Error("Invalid ID");return s;}
export class Clob {
 #orders=new Map();#ids=new Set();#accounts=new Map();#seq=0;#fills=[];
 constructor(initial=[]){for(const a of initial){const id=ident(a.owner);if(this.#accounts.has(id))throw Error("Duplicate owner");const parse=x=>x==="0"?0n:qty(x);this.#accounts.set(id,{base:parse(a.base),quote:parse(a.quote),baseLocked:0n,quoteLocked:0n});}}
 #account(id){const a=this.#accounts.get(id);if(!a)throw Error("Unknown account");return a;}
 #side(side){return [...this.#orders.values()].filter(o=>o.side===side).sort((a,b)=>a.price===b.price?a.seq-b.seq:side==="buy"?(a.price>b.price?-1:1):(a.price<b.price?-1:1));}
 #release(o){const a=this.#account(o.owner);if(o.side==="buy"){const q=o.remaining*o.price;a.quoteLocked-=q;a.quote+=q;}else{a.baseLocked-=o.remaining;a.base+=o.remaining;}}
 place(input){
  const id=ident(input.id),owner=ident(input.owner),side=input.side,tif=input.tif??"GTC",price=qty(input.price),size=qty(input.size);
  if(this.#ids.has(id)||!["buy","sell"].includes(side)||!["GTC","IOC","POST"].includes(tif)||price*size>MAX||this.#seq>=Number.MAX_SAFE_INTEGER-100000)throw Error("Invalid or duplicate order");
  const a=this.#account(owner),other=this.#side(side==="buy"?"sell":"buy"),cross=o=>side==="buy"?o.price<=price:o.price>=price;
  if(tif==="POST"&&other.some(cross))throw Error("Post-only would cross");
  if(side==="buy"?a.quote<price*size:a.base<size)throw Error("Insufficient available lots");
  if(side==="buy"){a.quote-=price*size;a.quoteLocked+=price*size;}else{a.base-=size;a.baseLocked+=size;}
  this.#ids.add(id);const o={id,owner,side,price,remaining:size,seq:++this.#seq};const fills=[];
  for(const maker of other){
   if(o.remaining===0n||!cross(maker))break;
   // Cancel taker remainder rather than self trade or skip price priority.
   if(maker.owner===owner){this.#release(o);o.remaining=0n;return {state:"SELF_TRADE_PREVENTED",fills};}
   const n=maker.remaining<o.remaining?maker.remaining:o.remaining,p=maker.price,buy=side==="buy"?o:maker,sell=side==="sell"?o:maker,b=this.#account(buy.owner),s=this.#account(sell.owner);
   b.quoteLocked-=n*buy.price;b.quote+=n*(buy.price-p);b.base+=n;s.baseLocked-=n;s.quote+=n*p;
   maker.remaining-=n;o.remaining-=n;
   const fill={seq:++this.#seq,maker:maker.id,taker:id,price:String(p),size:String(n),side};fills.push(fill);this.#fills.push(fill);
   if(maker.remaining===0n)this.#orders.delete(maker.id);
  }
  if(o.remaining>0n&&tif==="IOC"){this.#release(o);return {state:"IOC_REMAINDER_CANCELED",fills};}
  if(o.remaining>0n){this.#orders.set(id,o);return {state:"RESTING",fills};}
  return {state:"FILLED",fills};
 }
 cancel(owner,id){const o=this.#orders.get(id);if(!o||o.owner!==owner)throw Error("Order not owned or open");this.#release(o);this.#orders.delete(id);}
 snapshot(){const depth=side=>{const levels=new Map();for(const o of this.#side(side))levels.set(o.price,(levels.get(o.price)||0n)+o.remaining);return [...levels].map(([p,n])=>({price:String(p),size:String(n)}));};return {mode:"INTERNAL_UNFUNDED",bids:depth("buy"),asks:depth("sell"),accounts:[...this.#accounts].map(([owner,a])=>({owner,...Object.fromEntries(Object.entries(a).map(([k,v])=>[k,String(v)]))})),fills:this.#fills.map(x=>({...x}))};}
}
