import {test} from "node:test";import assert from "node:assert/strict";import {strictBar,strictSeries,freshTail} from "../src/lib/ohlcv-integrity.mjs";
const b={time:600,open:2,high:4,low:1,close:3,volume:9};
test("reject missing, fabricated-by-coercion, invalid and future OHLC",()=>{for(const row of [{...b,open:undefined},{...b,high:2},{...b,low:5},{...b,close:"3"},{...b,volume:-1},{...b,time:901}])assert.equal(strictBar(row,900),null);assert.deepEqual(strictBar(b,900),b);});
test("deduplicate exact rows, discard conflicts and retain missing intervals",()=>{assert.deepEqual(strictSeries([b,b,{...b,time:120},{...b,time:300},{...b,time:300,close:4}],900).map(x=>x.time),[120,600]);});
test("stale and future tails cannot qualify as fresh",()=>{assert.equal(freshTail([b],60,900),false);assert.equal(freshTail([b],60,720),true);assert.equal(freshTail([b],60,599),false);assert.equal(freshTail([],60,720),false);});
