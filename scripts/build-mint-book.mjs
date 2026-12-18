/** Measure the mint lease. One row per mint, with the lists that proposed it.
 *  node scripts/build-mint-book.mjs
 *  node scripts/build-mint-book.mjs --mint <address>
 */
import { writeFileSync, readFileSync } from "node:fs";

const FILE = new URL("../src/lib/mint-book/catalog.json", import.meta.url);
const JUP_PUBLISHABLE = readFileSync(new URL("../src/lib/jup-key.ts", import.meta.url), "utf8").match(/jup_pub_[a-f0-9]+/)?.[0] || "";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BIT = { jupiter: 1, coingecko: 2, spl: 4, raydium: 8, orca: 16 };
const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CAP = 15_000;

const mintArg = process.argv.includes("--mint") ? process.argv[process.argv.indexOf("--mint") + 1] : "";
const resume = process.argv.includes("--resume");
const JUP_HEADERS = { accept: "application/json", "user-agent": "SendaMintBook", "x-api-key": JUP_PUBLISHABLE };

function saneMeta(row) {
  const symbol = row.symbol.trim();
  const name = row.name.trim();
  if (!symbol || !name || symbol.length > 20) return false;
  if (row.decimals == null || !Number.isInteger(row.decimals)) return false;
  return row.decimals >= 0 && row.decimals <= 18;
}

function impactPercent(raw) {
  const n = Math.abs(Number(raw) || 0);
  return n > 1 ? n : n * 100;
}

async function getJson(url, headers = { accept: "application/json", "user-agent": "SendaMintBook" }) {
  let last = "no answer";
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(90_000) });
    if (r.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      last = "429";
      continue;
    }
    if (!r.ok) throw new Error(`${new URL(url).pathname} ${r.status}`);
    return r.json();
  }
  throw new Error(last);
}

function remember(map, counts, source, row) {
  const mint = String(row.mint || "");
  if (!MINT.test(mint)) return;
  const symbol = String(row.symbol || "").replace(/\s+/g, " ").trim().slice(0, 20);
  const name = String(row.name || symbol).replace(/\s+/g, " ").trim().slice(0, 48);
  const decimals = Number.isInteger(row.decimals) ? row.decimals : null;
  let cur = map.get(mint);
  if (!cur) {
    cur = { mint, symbol, name, decimals, mask: 0, price: 0 };
    map.set(mint, cur);
  }
  const bit = BIT[source];
  if ((cur.mask & bit) === 0) counts[source] = (counts[source] || 0) + 1;
  cur.mask |= bit;
  if (!cur.symbol && symbol) cur.symbol = symbol;
  if ((!cur.name || cur.name === cur.symbol) && name) cur.name = name;
  if (cur.decimals == null && decimals != null) cur.decimals = decimals;
  if (Number(row.price) > 0 && !(cur.price > 0)) cur.price = Number(row.price);
}

async function prices(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 80) {
    const part = ids.slice(i, i + 80);
    try {
      const body = await getJson(`https://api.jup.ag/price/v3?ids=${part.join(",")}`, JUP_HEADERS);
      for (const id of part) {
        const usd = Number(body?.[id]?.usdPrice);
        if (usd > 0) out.set(id, usd);
      }
    } catch (err) {
      console.error("price", err instanceof Error ? err.message : err);
    }
    if (i % 800 === 0) console.log("priced", Math.min(i + 80, ids.length), "/", ids.length);
  }
  return out;
}

async function buyQuote(mint) {
  const url = `https://api.jup.ag/swap/v1/quote?inputMint=${USDC}&outputMint=${mint}&amount=10000000&slippageBps=50`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const r = await fetch(url, { headers: JUP_HEADERS, signal: AbortSignal.timeout(12_000) });
    if (r.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
      continue;
    }
    const body = await r.json().catch(() => null);
    if (!r.ok || !body?.outAmount) return null;
    return { out: String(body.outAmount), impact: impactPercent(body.priceImpactPct) };
  }
  return { later: true };
}

async function pool(items, size, run) {
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const index = cursor++;
      await run(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: size }, () => worker()));
}

function writeBook(book) {
  writeFileSync(FILE, JSON.stringify(book));
}

async function remeasure(mint) {
  const book = JSON.parse(readFileSync(FILE, "utf8"));
  const row = (book.rows || []).find((item) => item[0] === mint);
  if (!row) throw new Error(`${mint} is not in the book.`);
  const quote = await buyQuote(mint);
  if (quote?.later) throw new Error("Jupiter is busy. Run this mint again.");
  if (!quote || !(BigInt(quote.out || "0") > 0n)) row[5] = 3;
  else if (quote.impact > 10) {
    row[5] = 4;
    row[7] = Number(quote.impact.toFixed(4));
  } else {
    row[5] = 1;
    row[7] = Number(quote.impact.toFixed(4));
  }
  book.admitted = book.rows.filter((item) => item[5] === 1).length;
  book.measuredAt = new Date().toISOString();
  writeBook(book);
  console.log(mint, row[1], row[5] === 1 ? "admitted" : "held", "impact", row[7]);
}

async function resumeBook() {
  const book = JSON.parse(readFileSync(FILE, "utf8"));
  const rows = book.rows || [];
  const missing = rows.filter((row) => row[5] === 2).map((row) => row[0]);
  console.log("resume priced-missing", missing.length, "admitted", book.admitted);
  const found = await prices(missing);
  for (const row of rows) {
    if (row[5] === 2 && found.has(row[0])) {
      row[6] = Number(found.get(row[0]).toFixed(8));
      row[5] = 3;
    }
  }
  const queue = rows.filter((row) => row[5] === 3 && row[6] > 0);
  let admitted = rows.filter((row) => row[5] === 1).length;
  let quoted = 0;
  console.log("resume quote", queue.length);
  await pool(queue, 4, async (row) => {
    if (admitted >= CAP) return;
    quoted += 1;
    try {
      const quote = await buyQuote(row[0]);
      if (quote?.later) return;
      if (quote && BigInt(quote.out || "0") > 0n && quote.impact <= 10) {
        row[5] = 1;
        row[7] = Number(quote.impact.toFixed(4));
        admitted += 1;
      } else if (quote && quote.impact > 10) {
        row[5] = 4;
        row[7] = Number(quote.impact.toFixed(4));
      } else if (quote === null) row[5] = 3;
    } catch {
      row[5] = 3;
    }
    if (quoted % 200 === 0) {
      book.priced = rows.filter((item) => item[6] > 0).length;
      book.admitted = admitted;
      book.measuredAt = new Date().toISOString();
      writeBook(book);
      console.log("quoted", quoted, "admitted", admitted);
    }
  });
  book.priced = rows.filter((item) => item[6] > 0).length;
  book.admitted = rows.filter((item) => item[5] === 1).length;
  book.measuredAt = new Date().toISOString();
  writeBook(book);
  console.log("resume done", { priced: book.priced, admitted: book.admitted });
}

async function main() {
  if (mintArg) {
    await remeasure(mintArg);
    return;
  }
  if (resume) {
    await resumeBook();
    return;
  }
  const map = new Map();
  const counts = {};
  const [jup, gecko, spl, ray, orca] = await Promise.all([
    getJson("https://lite-api.jup.ag/tokens/v2/tag?query=verified").catch((err) => (console.error("jupiter", err.message), [])),
    getJson("https://tokens.coingecko.com/solana/all.json").catch((err) => (console.error("coingecko", err.message), { tokens: [] })),
    getJson("https://cdn.jsdelivr.net/gh/solana-labs/token-list@main/src/tokens/solana.tokenlist.json").catch((err) => (console.error("spl", err.message), { tokens: [] })),
    getJson("https://api.raydium.io/v2/sdk/token/raydium.mainnet.json").catch((err) => (console.error("raydium", err.message), { official: [] })),
    getJson("https://api.mainnet.orca.so/v1/token/list").catch((err) => (console.error("orca", err.message), { tokens: [] })),
  ]);

  for (const row of Array.isArray(jup) ? jup : []) {
    remember(map, counts, "jupiter", { mint: row.id, symbol: row.symbol, name: row.name, decimals: row.decimals, price: row.usdPrice });
  }
  for (const row of gecko.tokens || []) {
    remember(map, counts, "coingecko", { mint: row.address, symbol: row.symbol, name: row.name, decimals: row.decimals });
  }
  for (const row of (spl.tokens || []).filter((row) => row.chainId === 101)) {
    remember(map, counts, "spl", { mint: row.address, symbol: row.symbol, name: row.name, decimals: row.decimals });
  }
  for (const row of ray.official || []) {
    remember(map, counts, "raydium", { mint: row.mint, symbol: row.symbol, name: row.name, decimals: row.decimals });
  }
  for (const row of orca.tokens || []) {
    remember(map, counts, "orca", { mint: row.mint, symbol: row.symbol, name: row.name, decimals: row.decimals });
  }

  const proposed = [...map.values()].filter(saneMeta);
  console.log("sources", counts, "union", map.size, "sane", proposed.length);
  const missing = proposed.filter((row) => !(row.price > 0)).map((row) => row.mint);
  const found = await prices(missing);
  for (const row of proposed) {
    if (!(row.price > 0) && found.has(row.mint)) row.price = found.get(row.mint);
  }
  const priced = proposed.filter((row) => row.price > 0);
  priced.sort((a, b) => Number((b.mask & 1) !== 0) - Number((a.mask & 1) !== 0));
  console.log("priced", priced.length);

  const rows = proposed.map((row) => [row.mint, row.symbol, row.name, row.decimals, row.mask, row.price > 0 ? 3 : 2, Number(row.price.toFixed(8)), 0]);
  const byMint = new Map(rows.map((row) => [row[0], row]));
  let admitted = 0;
  let quoted = 0;
  const queue = priced.slice(0, 20_000);
  await pool(queue, 8, async (row) => {
    if (admitted >= CAP) return;
    quoted += 1;
    let code = 3;
    let impact = 0;
    try {
      const quote = await buyQuote(row.mint);
      if (quote?.later) code = 3;
      else if (quote && BigInt(quote.out || "0") > 0n && quote.impact <= 10) {
        code = 1;
        impact = quote.impact;
        admitted += 1;
      } else if (quote && quote.impact > 10) {
        code = 4;
        impact = quote.impact;
      }
    } catch {
      code = 3;
    }
    const kept = byMint.get(row.mint);
    if (kept) {
      kept[5] = code;
      kept[7] = Number(impact.toFixed(4));
    }
    if (quoted % 250 === 0) {
      writeBook({ measuredAt: new Date().toISOString(), sources: counts, proposed: proposed.length, priced: priced.length, admitted, rows });
      console.log("quoted", quoted, "admitted", admitted);
    }
  });
  writeBook({ measuredAt: new Date().toISOString(), sources: counts, proposed: proposed.length, priced: priced.length, admitted, rows });
  console.log("done", { proposed: proposed.length, priced: priced.length, admitted, quoted });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
