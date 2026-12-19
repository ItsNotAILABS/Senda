import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeActionTerms,nativeQuoteReview,quoteDevnetSol,quoteTestUnits,signedTestUnits} from '../client/native-review.mjs';
const now=100_000;
const q={network:'devnet',action:'usdcToNo',amount:'1000000',expected:'1612345',minimum:'1596221',
 expiry:now+20_000,balanceSlot:20,simulationSlot:22,feeLamports:'5000',rentLamports:'2039280',newTokenAccounts:1};
test('Buy payout follows exact fractional simulation, with expected and minimum conditional P/L',()=>{
 const r=nativeQuoteReview(q,{now});
 assert.equal(r.input,'mUSDC');assert.equal(r.output,'NO');assert.equal(r.kind,'buy');
 assert.deepEqual(r.settlement,{ifWinGross:1612345n,ifWinMinimumGross:1596221n,
  ifWinNet:612345n,ifWinMinimumNet:596221n,ifLoseGross:0n,ifLoseNet:-1000000n});
 assert.equal(quoteTestUnits(r.expected),'1.612345');
 assert.equal(signedTestUnits(r.settlement.ifWinNet),'+0.612345');
 assert.equal(signedTestUnits(r.settlement.ifLoseNet),'−1');
 assert.equal(quoteDevnetSol(r.fee),'0.000005');
 assert.equal(quoteDevnetSol(r.rent),'0.00203928');
});
test('A simulated winner at the minimum can still lose collateral; never promise break even',()=>{
 const r=nativeQuoteReview({...q,expected:'1000001',minimum:'990000'},{now});
 assert.equal(r.settlement.ifWinNet,1n);
 assert.equal(r.settlement.ifWinMinimumNet,-10000n);
 assert.equal(signedTestUnits(-1n),'−0.000001');
});
test('Sell shows proceeds and claim uses exact winning-side units, without modeling another win/loss',()=>{
 const sold=nativeQuoteReview({...q,action:'yesToUsdc',amount:'400000',expected:'500000',minimum:'495000'},{now});
 assert.equal(sold.input,'YES');assert.equal(sold.output,'mUSDC');assert.equal(sold.settlement,null);
 const claim={...q,action:'claim',amount:'500000',expected:'500000',minimum:'500000'};
 assert.equal(nativeQuoteReview(claim,{winner:'no',now}).input,'NO');
 assert.equal(nativeQuoteReview(claim,{winner:'yes',now}).settlement,null);
 assert.equal(nativeQuoteReview(claim,{now}),null);
 assert.equal(nativeQuoteReview({...claim,expected:'500001'},{winner:'yes',now}),null);
 assert.equal(nativeActionTerms('claim','outside'),null);
});
test('No payout or control evidence for wrong network, bad token strings, stale slot or expired quote',()=>{
 for(const props of [{network:'mainnet'},{action:'bad'},{expiry:now},{expiry:now+31_000},
  {balanceSlot:23},{simulationSlot:0},{expected:'1e6'},{expected:'0'},{amount:'100000001'},
  {feeLamports:'-1'},{newTokenAccounts:0},{newTokenAccounts:4},{minimum:'1'}])
  assert.equal(nativeQuoteReview({...q,...props},{now}),null);
 assert.equal(nativeQuoteReview(q,{now:NaN}),null);
});
