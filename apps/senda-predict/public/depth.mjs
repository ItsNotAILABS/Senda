const ONE=1_000_000;
const price=s=>typeof s==='string'&&/^0\.\d{1,6}$/.test(s)?Number((s.slice(2)+'000000').slice(0,6)):0;
function levels(input){
 if(!Array.isArray(input)||input.length>200)return null;
 const combined=new Map();
 for(const v of input){
  if(!Array.isArray(v)||v.length!==2||typeof v[1]!=='string'||!/^\d{1,8}(\.\d{1,4})?$/.test(v[1]))return null;
  const p=price(v[0]),sz=Math.floor(Number(v[1]));
  if(!p)return null;
  if(sz>0)combined.set(p,(combined.get(p)||0)+sz);
 }
 return [...combined].sort((a,b)=>b[0]-a[0]);
}
export function parseBook(raw){
 const yes=levels(raw?.orderbook_fp?.yes_dollars),no=levels(raw?.orderbook_fp?.no_dollars);
 if(!yes||!no)return null;
 if(yes.length&&no.length&&yes[0][0]+no[0][0]>=ONE)return null;
 return {yes,no};
}
export function walk(book,side,intent,quantity,limit=null){
 if(!book||!['yes','no'].includes(side)||!['buy','sell'].includes(intent)||!Number.isSafeInteger(quantity)||quantity<1||quantity>100000)return null;
 const opposite=side==='yes'?'no':'yes';
 const quotes=intent==='sell'?book[side]:book[opposite].map(([p,n])=>[ONE-p,n]);
 let filled=0,gross=0,worst=null;
 for(const [p,n] of quotes){
  if(!Number.isSafeInteger(p)||p<=0||p>=ONE||!Number.isSafeInteger(n)||n<1)return null;
  if(limit!==null&&(intent==='buy'?p>limit:p<limit))break;
  const take=Math.min(n,quantity-filled);
  gross+=p*take;filled+=take;worst=p;
  if(filled===quantity)break;
 }
 return {filled,gross,worst,average:filled?gross/filled:null,complete:filled===quantity};
}
