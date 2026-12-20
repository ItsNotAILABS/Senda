import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { budgetToUsdcRaw, checkExactInQuote, formatRawAmount, readIndicativeTicket, USDC_MINT } from "../src/lib/jup-quote-intent.mjs";
const mint = "So11111111111111111111111111111111111111112";
const intent = { inputMint: USDC_MINT, outputMint: mint, amount: "25000000", slippageBps: 100 };
const response = (r) => ({ ...r, inAmount: r.amount, outAmount: "671234567", otherAmountThreshold: "664522221", swapMode: "ExactIn", priceImpactPct: "0.002", routePlan: [{}] });
test("bounded micro-USDC amounts are exact", () => {
  assert.equal(budgetToUsdcRaw(25), "25000000");
  assert.equal(budgetToUsdcRaw(1.000001), "1000001");
  for (const bad of [0, -1, 0.0000001, 1.0000001, Infinity, 1000001]) assert.throws(() => budgetToUsdcRaw(bad));
});
test("unmatched mint, raw amount, transaction, slippage, or minimum are rejected", () => {
  for (const diff of [{ inputMint: mint }, { inAmount: "25000001" }, { outAmount: "18446744073709551616" }, { otherAmountThreshold: "671234568" }, { swapMode: "ExactOut" }, { slippageBps: 500 }, { transaction: "tx" }, { priceImpactPct: "N/A" }]) {
    assert.throws(() => checkExactInQuote(intent, { ...response(intent), ...diff }));
  }
});
test("sell previews feed the raw output of the reverse buy into the exact sell", async () => {
  const calls = [];
  const result = await readIndicativeTicket({ mint, usd:25, side:"sell" }, {
    readQuote: async (r) => { calls.push(r); return response(r); }, readDecimals: async () => 9,
  });
  assert.deepEqual(calls.map(({inputMint,outputMint,amount})=>[inputMint,outputMint,amount]), [
    [USDC_MINT,mint,"25000000"], [mint,USDC_MINT,"671234567"],
  ]);
  assert.equal(result.inputDecimals, 9);
  assert.equal(formatRawAmount(result.quote.inAmount,result.inputDecimals),"0.671234567");
  assert.equal(formatRawAmount("18446744073709551615",9),"18446744073.709551615");
});
test("reverse mismatch or unverified decimals stop before the sell quote", async () => {
  for (const bad of ["reverse","decimals"]) {
    let calls=0;
    await assert.rejects(() => readIndicativeTicket({mint,usd:25,side:"sell"}, {
      readQuote:async(r) => { calls++; return {...response(r),inAmount:bad==="reverse"?"1":r.amount}; },
      readDecimals:async()=>bad==="decimals"?null:9,
    }));
    assert.equal(calls,1);
  }
});
test("display can withhold buy precision and both existing wallet buttons use the selected preset", async () => {
  const q=await readIndicativeTicket({mint,usd:100,side:"buy"}, {readQuote:async(r)=>response(r),readDecimals:async()=>{throw Error("timeout");}});
  assert.equal(q.quote.inAmount,"100000000");
  assert.equal(q.outputDecimals,null);
  const ui=readFileSync(new URL("../src/components/jup-ticket.tsx",import.meta.url),"utf8");
  assert.equal([...ui.matchAll(/<FillButton\s+mint=\{stock\.mint\}\s+usd=\{usd\}/g)].length,2);
  assert.match(ui,/quoted\?\.key === quoteKey/);
});
