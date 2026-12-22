import { chainTape, listPrints, researchStatus } from "../../mcp/tools.mjs";

async function fetchEventIntel(query) {
  const origin = process.env.SENDA_EVENT_INTELLIGENCE_ORIGIN;
  const token = process.env.SENDA_EVENT_INTELLIGENCE_TOKEN;
  if (!origin || !token || token.length < 16) {
    return { configured: false, status: "unavailable", items: [], error: null };
  }
  try {
    const url = new URL("/v1/markets", origin);
    if (query) url.searchParams.set("q", query);
    url.searchParams.set("limit", "8");
    const res = await fetch(url, {
      headers: { authorization: "Bearer " + token, accept: "application/json" },
      signal: AbortSignal.timeout(7000),
      redirect: "error",
    });
    if (!res.ok) {
      return { configured: true, status: "error", items: [], error: "Event Intelligence HTTP " + res.status };
    }
    const body = await res.json();
    const rows = Array.isArray(body?.markets) ? body.markets : Array.isArray(body?.items) ? body.items : [];
    return { configured: true, status: "live", items: rows.slice(0, 8), error: null };
  } catch (err) {
    return {
      configured: true,
      status: "error",
      items: [],
      error: err instanceof Error ? err.message : "Event Intelligence unreachable",
    };
  }
}

export async function getAlwaysOnResearch(query = "") {
  const q = String(query || "").trim().toLowerCase();
  const posture = researchStatus();

  const [printsRes, tapeRes, eventIntel] = await Promise.all([
    listPrints().then((rows) => ({ ok: true, rows })).catch((e) => ({ ok: false, rows: [], error: e.message })),
    chainTape().then((data) => ({ ok: data.ok, rows: data.rows || [] })).catch((e) => ({ ok: false, rows: [], error: e.message })),
    fetchEventIntel(q),
  ]);

  const prestockSignals = printsRes.rows
    .filter((r) => !q || r.symbol.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))
    .map((r) => ({
      kind: "prestock_spread",
      symbol: r.symbol,
      name: r.name,
      mint: r.mint,
      priceUsd: r.last,
      markUsd: r.mark,
      premiumPct: r.premium != null ? Math.round(r.premium * 10000) / 100 : null,
      source: "prestocks.com",
    }))
    .sort((a, b) => Math.abs(b.premiumPct || 0) - Math.abs(a.premiumPct || 0))
    .slice(0, 6);

  const tapeMovers = tapeRes.rows
    .filter((r) => (r.usd ?? r.price) != null && (!q || String(r.symbol || "").toLowerCase().includes(q) || String(r.name || "").toLowerCase().includes(q)))
    .map((r) => ({
      kind: "chain_mover",
      symbol: r.symbol,
      name: r.name || r.symbol,
      mint: r.mint || null,
      priceUsd: Number(r.usd ?? r.price),
      change24hPct: r.change24h != null ? Math.round(Number(r.change24h) * 10000) / 100 : null,
      venue: r.sign || "price",
      source: r.mint ? "jupiter" : "defillama",
    }))
    .sort((a, b) => Math.abs(b.change24hPct || 0) - Math.abs(a.change24hPct || 0))
    .slice(0, 6);

  const externalNewsConfigured = posture.providers.some(
    (p) => p.id !== "public_market_tape" && p.configured,
  );

  return {
    checkedAt: new Date().toISOString(),
    query: q || null,
    externalResearchAvailable: externalNewsConfigured,
    providers: posture.providers,
    eventIntelligence: eventIntel,
    liveTape: {
      prestocksOk: printsRes.ok,
      chainTapeOk: tapeRes.ok,
      prestockSignals,
      tapeMovers,
    },
    honestyNote:
      "Live tape metrics come directly from PreStocks, Jupiter, and DefiLlama. External web/news research providers are shown as unavailable when unconfigured; Senda never invents headlines.",
  };
}
