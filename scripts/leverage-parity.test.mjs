import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { leverageInput, leverageQuote } from "../src/lib/leverage-admission.ts";

const intent = { owner:"So11111111111111111111111111111111111111112", asset:"SOL", side:"long", collateral:50.123456, leverage:5, maxLeverage:20 };
const quote = { averagePriceUsd:"100000000", liquidationPriceUsd:"82000000", positionSizeUsd:"250000000", positionCollateralUsd:"50000000", openFeeUsd:"150000", leverage:"5.02", side:"long" };
const cases = [];
function input(change) { cases.push({ op:"leverage_input", intent:{...intent,...change} }); }
function review(change, amt) { cases.push({ op:"leverage_review", intent:{...intent,...amt}, quote:{...quote,...change} }); }
input({});
for (const owner of ["1".repeat(32), "1".repeat(33), "0".repeat(32), "z".repeat(44), "😀".repeat(16)]) input({owner});
for (const collateral of [9.999999,10,10.000001,50.1234567,4999.999999,5000,5000.000001,"5e1",true,null]) input({collateral});
for (const leverage of [1,1.09,1.1,5.01,20,20.1,-0,50,50.1]) for (const maxLeverage of [20,50,250]) input({leverage,maxLeverage});
for (const asset of ["SOL","ETH","BTC","DOGE"]) for (const side of ["long","short","LONG"]) input({asset,side});
review({});
review({side:"short", liquidationPriceUsd:"118000000"},{side:"short"});
review({side:"short", liquidationPriceUsd:"82000000"},{side:"short"});
review({averagePriceUsd:"2000000",liquidationPriceUsd:"1999999"}); // half-up tie
review({averagePriceUsd:"1", liquidationPriceUsd:"9007199254740991",side:"short"},{side:"short"});
for (const k of Object.keys(quote)) {
  for (const v of [null,undefined,0,"0","1e9","9007199254740992","100000000\n","",true,"20.000000000001"]) review({[k]:v});
}
for(let i=0;i<257;i++) {
  const entry=100000+i*5971, liq=1+(i*3931)%(entry-1);
  review({averagePriceUsd:String(entry),liquidationPriceUsd:String(liq),openFeeUsd:String(i*911)});
}
const actual = cases.map(c=>{
  try {
    return c.op==="leverage_input" ? {ok:true,payload:leverageInput(c.intent)}
      : {ok:true,quote:leverageQuote(c.intent,c.quote)};
  } catch(e) { return {ok:false,error:e.message}; }
});
test("deploy-native Node mirrors Python acceptance, rejections, exact payloads, and displayed liquidation math",()=>{
  const p=spawnSync("python3",["-c","import json,sys; from senda_risk.engine import review; print(json.dumps([review(x) for x in json.load(sys.stdin)]))"],{
    encoding:"utf8", input:JSON.stringify(cases), env:{...process.env,PYTHONPATH:"py",PYTHONDONTWRITEBYTECODE:"1"}
  });
  assert.equal(p.status,0,p.stderr);
  const expected=JSON.parse(p.stdout);
  assert.equal(expected.length,cases.length);
  for(let i=0;i<expected.length;i++) {
    assert.equal(actual[i].ok,expected[i].ok,JSON.stringify(cases[i]));
    if(expected[i].ok) assert.deepEqual(actual[i],expected[i],JSON.stringify(cases[i]));
  }
  console.log(`${cases.length} provider/intent parity fixtures`);
});
