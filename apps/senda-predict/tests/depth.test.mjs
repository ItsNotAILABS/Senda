import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBook,walk} from '../public/depth.mjs';
import {readReview} from '../api/markets.mjs';
const raw={orderbook_fp:{yes_dollars:[['0.4600','4.00'],['0.4000','5.00']],no_dollars:[['0.5100','2.50'],['0.4700','10.00']]}};
test('Entry walks opposing bids converted to asks; exit walks same-side bids',()=>{
 const b=parseBook(raw);
 assert.deepEqual(walk(b,'yes','buy',4,530000),{filled:4,gross:2040000,worst:530000,average:510000,complete:true});
 assert.equal(walk(b,'yes','sell',8,440000).filled,4);
 assert.equal(walk(b,'no','buy',8,500000).filled,0);
});
test('Empty book shows no depth and invalid or crossed book refuses prices',()=>{
 assert.equal(walk(parseBook({orderbook_fp:{yes_dollars:[],no_dollars:[]}}),'yes','buy',1).filled,0);
 assert.equal(parseBook({orderbook_fp:{yes_dollars:[['0.50','2']],no_dollars:[['0.51','2']]}}),null);
 assert.equal(parseBook({orderbook_fp:{yes_dollars:[['NaN','2']],no_dollars:[]}}),null);
});
test('Review verifies exact open market before returning expiring public book',async()=>{
 const now=Date.now(), id='KXSOL-TEST';
 const f=async(url)=>Response.json(url.includes('orderbook')?raw:{market:{ticker:id,event_ticker:'KXSOL',market_type:'binary',title:'SOL event',close_time:new Date(now+9000).toISOString(),status:'active'}});
 const x=await readReview(id,f,()=>now);assert.equal(x.id,id);assert.equal(x.expiresAt,now+9000);assert.equal(x.execution,'not-enabled');
 await assert.rejects(readReview('KXSOL-OTHER',f,()=>now),{status:409});
});
