import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario,formatMoney} from '../public/payout.mjs';
test('Budget includes entered fees and leaves cash not used for whole contracts',()=>{
 const s=scenario({amount:'20',entry:'47',entryFee:'0.60'});
 assert.equal(s.quantity,41n);assert.equal(s.cost,19_870_000n);assert.equal(s.unused,130_000n);
 assert.equal(s.win,41_000_000n);assert.equal(s.winNet,21_130_000n);assert.equal(s.loss,-19_870_000n);
});
test('Partial exits allocate entry fee and model remainder win and loss without double counting',()=>{
 const s=scenario({mode:'contracts',amount:'10',entry:'40',entryFee:'1',exit:'65',exitFee:'0.25',exitPercent:'50'});
 assert.deepEqual(s.exit,{sold:5n,remaining:5n,proceeds:3_000_000n,net:500_000n,breakEven:550_000n,ifRestWins:3_000_000n,ifRestLoses:-2_000_000n});
});
test('Full exit has same net regardless of eventual settlement',()=>{
 const s=scenario({mode:'contracts',amount:'9',entry:'40',exit:'60'});
 assert.equal(s.exit.net,1_800_000n);assert.equal(s.exit.ifRestWins,s.exit.ifRestLoses);
});
test('Rejects malformed numbers, negative fees, insufficient budget, fractional quantity and impossible target',()=>{
 for(const input of [{amount:'2e3'},{entry:'0'},{entry:'1000'},{entryFee:'-1'},{entryFee:'15'},{amount:'1.1',mode:'contracts'}])
  assert.equal(scenario({amount:'10',entry:'40',...input}).ok,false);
 assert.equal(scenario({amount:'1',entry:'80',exit:'70',exitPercent:'25'}).exit,null);
 assert.equal(scenario({amount:'10',entry:'80',exit:'100'}).exit,null);
});
test('Subpenny amounts are not rounded to zero in calculation',()=>{
 const s=scenario({amount:'1',entry:'0.9999'});
 assert.equal(s.quantity,100n);assert.equal(s.unused,100n);assert.equal(formatMoney(s.unused),'<$0.01');
});

test('Alternative settlement models a split plus fees and partial exit without double counting',()=>{
 const s=scenario({mode:'contracts',amount:'10',entry:'40',entryFee:'1',exit:'65',exitFee:'0.25',exitPercent:'50',alternative:'50'});
 assert.deepEqual(s.alternative,{payout:500000n,gross:5000000n,net:0n,afterExitNet:500000n});
 assert.equal(scenario({amount:'10',entry:'40',alternative:'0'}).alternative.net,-10000000n);
 assert.equal(scenario({amount:'10',entry:'40',alternative:'100.01'}).ok,false);
});
