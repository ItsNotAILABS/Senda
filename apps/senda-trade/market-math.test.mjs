import {test} from "node:test";import assert from "node:assert/strict";
import {windowOf,heikin,profile,deltaSeries,fibLevels,zoomAt} from "./market-math.mjs";
test("time axis retains missing intervals and clamps pan",()=>{const b=[{t:0},{t:900}];assert.deepEqual(windowOf(b,300,4,0),{start:0,end:1200,step:300,count:4});assert.equal(windowOf(b,300,2,99).start,0);});
test("Heikin Ashi resets after an unknown interval",()=>{const rows=heikin([{t:0,o:2,h:5,l:1,c:4},{t:600,o:10,h:14,l:9,c:12}],300);assert.equal(rows[0].c,3);assert.equal(rows[1].o,11);});
test("profile and cumulative delta preserve observed quote volume",()=>{const p=profile([{price:1,notional:5,side:"buy"},{price:2,notional:7,side:"sell"}],1,2,2);assert.equal(p[0].buy,5);assert.equal(p[1].sell,7);assert.deepEqual(deltaSeries([{t:0,buyVolume:5,sellVolume:2},{t:1,buyVolume:0,sellVolume:4}]).map(x=>x.cumulative),[3,-1]);});
test("Fibonacci endpoints and bounded anchored zoom",()=>{const f=fibLevels(10,20);assert.equal(f[0].price,20);assert.equal(f.at(-1).price,10);assert.deepEqual(zoomAt(100,0,.5,.5),{span:50,offset:25});assert.equal(zoomAt(4,0,.5,.1).span,4);});
