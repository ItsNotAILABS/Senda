const LOGO_MAP = {
  SOL: "/sol.svg",
  OPENAI: "/logos/openai.png",
  ANTHROPIC: "/logos/anthropic.png",
  SPACEX: "/logos/spacex.png",
  ANDURIL: "/logos/anduril.png",
  KALSHI: "/logos/kalshi.png",
  NEURALINK: "/logos/neuralink.png",
  FIGUREAI: "/logos/figureai.png",
  POLYMARKET: "/logos/polymarket.png",
  XAI: "/logos/xai.png",
};

const state = {
  markets: [],
  selectedKey: "SOL",
  execMode: "paper",
  side: "buy",
  walletAddress: "",
  blotter: [],
  mcpTools: [],
  researchCountdown: 45,
  chatHistory: [],
  model: null,
  marketRetryCount: 0,
};
let marketRetryTimer = null;

try {
  const saved = JSON.parse(localStorage.getItem("senda_agent_paper_blotter") || "[]");
  if (Array.isArray(saved)) state.blotter = saved.slice(0, 30);
} catch {
  state.blotter = [];
}

const el = (id) => document.getElementById(id);

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtUsd(v) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  if (Math.abs(n) >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return "$" + n.toFixed(2);
  return "$" + n.toPrecision(4);
}

function fmtPct(v) {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const n = Number(v);
  return (n >= 0 ? "+" : "") + n.toFixed(2) + "%";
}

function saveBlotter() {
  try {
    localStorage.setItem("senda_agent_paper_blotter", JSON.stringify(state.blotter.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

function currentMarket() {
  return state.markets.find((m) => m.key === state.selectedKey) || state.markets[0] || null;
}

function updateRiskReadout() {
  const sl = Number(el("slInput").value) || 0;
  const tp = Number(el("tpInput").value) || 0;
  const rr = sl > 0 && tp > 0 ? (tp / sl).toFixed(2) + "R" : "—";
  el("rrReadout").textContent = rr + " · 2 bps";
}

function renderTicker() {
  const strip = el("tickerStrip");
  const featured = ["SOL", "BTC", "ETH", "OPENAI"];
  const picked = [];
  for (const sym of featured) {
    const hit = state.markets.find((m) => m.symbol.toUpperCase() === sym);
    if (hit) picked.push(hit);
  }
  if (!picked.length) {
    strip.innerHTML = '<span class="ticker-loading">Live tape unavailable (upstream unreachable)</span>';
    return;
  }
  strip.innerHTML = picked
    .map((m) => {
      const chg = m.change24h != null ? fmtPct(m.change24h) : m.premiumPct != null ? fmtPct(m.premiumPct) + " prem" : "";
      const cls = (m.change24h ?? m.premiumPct ?? 0) >= 0 ? "up" : "down";
      return (
        '<button type="button" class="ticker-item" data-pick="' +
        esc(m.key) +
        '">' +
        '<span class="ticker-sym">' +
        esc(m.symbol) +
        "</span>" +
        '<span class="ticker-px">' +
        esc(fmtUsd(m.price)) +
        "</span>" +
        (chg ? '<span class="ticker-chg ' + cls + '">' + esc(chg) + "</span>" : "") +
        "</button>"
      );
    })
    .join("");

  strip.querySelectorAll("[data-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.selectedKey = btn.dataset.pick;
      el("marketSelect").value = state.selectedKey;
      renderSelectedMarket();
    });
  });
}

function renderMarketSelect() {
  const sel = el("marketSelect");
  sel.innerHTML = state.markets
    .map(
      (m) =>
        '<option value="' +
        esc(m.key) +
        '">' +
        esc(m.symbol) +
        " · " +
        esc(m.kindLabel) +
        (m.price != null ? " (" + fmtUsd(m.price) + ")" : "") +
        "</option>",
    )
    .join("");
  if (state.markets.some((m) => m.key === state.selectedKey)) {
    sel.value = state.selectedKey;
  } else if (state.markets[0]) {
    state.selectedKey = state.markets[0].key;
    sel.value = state.selectedKey;
  }
  renderSelectedMarket();
}

function renderSelectedMarket() {
  const m = currentMarket();
  if (!m) return;
  el("selectedLogo").src = LOGO_MAP[m.symbol.toUpperCase()] || "/favicon.svg";
  el("selectedPrice").textContent = fmtUsd(m.price);
  const subParts = [m.venue.toUpperCase()];
  if (m.price == null) subParts.push("price unavailable");
  if (m.change24h != null) subParts.push("24h " + fmtPct(m.change24h));
  if (m.premiumPct != null) subParts.push("prem " + fmtPct(m.premiumPct));
  el("selectedChange").textContent = subParts.join(" · ");
  el("tradeVenueMeta").textContent = m.kindLabel + " · " + m.venue.toUpperCase();
}

function renderBlotter() {
  el("blotterCount").textContent = String(state.blotter.length);
  const empty = el("blotterEmpty");
  const list = el("blotterList");
  if (!state.blotter.length) {
    empty.hidden = false;
    list.innerHTML = "";
    return;
  }
  empty.hidden = true;
  list.innerHTML = state.blotter
    .map((row) => {
      const sideCls = row.side === "buy" ? "lime" : "down";
      const liveMkt = state.markets.find((m) => m.symbol.toUpperCase() === String(row.symbol).toUpperCase());
      let pnlHtml = "";
      if (liveMkt && liveMkt.price > 0 && row.entryPriceUsd > 0) {
        const diff = (liveMkt.price - row.entryPriceUsd) / row.entryPriceUsd;
        const signed = row.side === "buy" ? diff : -diff;
        const usdPnl = signed * row.notionalUsd;
        const pCls = usdPnl >= 0 ? "lime" : "down";
        pnlHtml = '<span class="kv-val ' + pCls + '">' + (usdPnl >= 0 ? "+" : "") + "$" + usdPnl.toFixed(2) + "</span>";
      }
      return (
        '<div class="blotter-row">' +
        "<div>" +
        '<span class="kv-val ' +
        sideCls +
        '" style="display:inline">' +
        esc(row.side.toUpperCase()) +
        " " +
        esc(row.symbol) +
        "</span>" +
        '<div class="signal-src">$' +
        esc(row.notionalUsd) +
        " @ " +
        esc(fmtUsd(row.entryPriceUsd)) +
        " · PAPER</div>" +
        "</div>" +
        '<div style="text-align:right">' +
        (pnlHtml || "<span>" + esc(Number(row.quantity).toFixed(4)) + " units</span>") +
        '<div class="signal-src">fee $' +
        esc(row.feeUsd) +
        "</div>" +
        "</div>" +
        "</div>"
      );
    })
    .join("");
}

async function loadMarkets() {
  try {
    const res = await fetch("/api/markets");
    const data = await res.json();
    const list = [];
    const seen = new Set();

    const tapeByMint = new Map();
    const tapeBySym = new Map();
    for (const r of data.tape?.rows || []) {
      if (r.mint) tapeByMint.set(r.mint, r);
      if (r.symbol) tapeBySym.set(String(r.symbol).toUpperCase(), r);
    }

    for (const s of data.book?.solana || []) {
      const t = tapeByMint.get(s.mint) || tapeBySym.get(s.symbol.toUpperCase());
      const key = "SOL:" + s.symbol;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        key: s.symbol,
        symbol: s.symbol,
        name: s.name,
        mint: s.mint,
        venue: s.sign,
        kindLabel: "Solana Spot",
        price: t?.usd ?? t?.price ?? null,
        change24h: t?.change24h != null ? Number(t.change24h) * 100 : null,
        premiumPct: null,
      });
    }

    for (const p of data.prints || []) {
      list.push({
        key: "PRE:" + p.symbol,
        symbol: p.symbol,
        name: p.name,
        mint: p.mint,
        venue: "jupiter",
        kindLabel: "PreStocks",
        price: p.last,
        change24h: null,
        premiumPct: p.premium != null ? Math.round(p.premium * 10000) / 100 : null,
      });
    }

    for (const e of data.book?.evm || []) {
      const t = tapeBySym.get(e.tape.toUpperCase());
      list.push({
        key: "EVM:" + e.tape,
        symbol: e.tape,
        name: e.symbol + " (" + e.chain + ")",
        tape: e.tape,
        mint: null,
        venue: "lifi",
        kindLabel: e.chain + " EVM",
        price: t?.usd ?? t?.price ?? null,
        change24h: t?.change24h != null ? Number(t.change24h) * 100 : null,
        premiumPct: null,
      });
    }

    state.markets = list;
    renderTicker();
    renderMarketSelect();
    renderBlotter();
    const solMkt = list.find((m) => m.symbol.toUpperCase() === "SOL");
    if ((!solMkt || !(solMkt.price > 0)) && state.marketRetryCount < 3) {
      state.marketRetryCount += 1;
      const delay = state.marketRetryCount * 3000;
      if (marketRetryTimer) clearTimeout(marketRetryTimer);
      marketRetryTimer = setTimeout(() => {
        marketRetryTimer = null;
        void loadMarkets();
      }, delay);
    } else if (solMkt && solMkt.price > 0) {
      state.marketRetryCount = 0;
      if (marketRetryTimer) {
        clearTimeout(marketRetryTimer);
        marketRetryTimer = null;
      }
    }
    return data;
  } catch {
    el("tickerStrip").innerHTML = '<span class="ticker-loading">Market feed offline</span>';
    return null;
  }
}

function renderCardHtml(card) {
  if (!card) return "";
  if (card.type === "tape") {
    const rows = (card.rows || []).slice(0, 6);
    const prints = (card.prints || []).slice(0, 5);
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Live Senda Tape</span><span>' +
      rows.length +
      " chain · " +
      prints.length +
      " PreStocks</span></div>" +
      '<table class="data-table"><thead><tr><th>Symbol</th><th>Venue</th><th class="num">Price</th><th class="num">24h / Prem</th></tr></thead><tbody>' +
      rows
        .map(
          (r) =>
            "<tr><td><strong>" +
            esc(r.symbol) +
            "</strong></td><td>" +
            esc(r.sign || "price") +
            '</td><td class="num">' +
            esc(fmtUsd(r.usd ?? r.price)) +
            '</td><td class="num">' +
            esc(r.change24h != null ? fmtPct(Number(r.change24h) * 100) : "—") +
            "</td></tr>",
        )
        .join("") +
      prints
        .map(
          (p) =>
            "<tr><td><strong>" +
            esc(p.symbol) +
            '</strong></td><td>prestocks</td><td class="num">' +
            esc(fmtUsd(p.last)) +
            '</td><td class="num">' +
            esc(p.premium != null ? fmtPct(p.premium * 100) : "—") +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  }

  if (card.type === "prints") {
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Live PreStock Prints</span><span>prestocks.com</span></div>' +
      '<table class="data-table"><thead><tr><th>Symbol</th><th class="num">Token Print</th><th class="num">Mark</th><th class="num">Premium</th></tr></thead><tbody>' +
      (card.prints || [])
        .map(
          (p) =>
            "<tr><td><strong>" +
            esc(p.symbol) +
            '</strong></td><td class="num">' +
            esc(fmtUsd(p.last)) +
            '</td><td class="num">' +
            esc(fmtUsd(p.mark)) +
            '</td><td class="num">' +
            esc(p.premium != null ? fmtPct(p.premium * 100) : "—") +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>"
    );
  }

  if (card.type === "quote" && card.quote) {
    const q = card.quote;
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Live ' +
      esc(card.venue.toUpperCase()) +
      " Quote · " +
      esc(card.symbol) +
      "</span><span>UNSIGNED</span></div>" +
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">Side</span><span class="kv-val ' +
      (q.side === "buy" ? "lime" : "down") +
      '">' +
      esc(String(q.side || "").toUpperCase()) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Out Qty</span><span class="kv-val">' +
      esc(q.out != null ? Number(q.out).toFixed(6) : q.toAmount || "—") +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Impact</span><span class="kv-val">' +
      esc(q.priceImpactPct != null ? q.priceImpactPct + "%" : "—") +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Offered</span><span class="kv-val lime">' +
      (q.offered === false ? "No" : "Yes") +
      "</span></div>" +
      "</div>" +
      (q.sign
        ? '<div class="handoff-bar"><span class="panel-meta">Wallet signs — no tx in payload</span><a class="handoff-link" href="' +
          esc(q.sign) +
          '" target="_blank" rel="noreferrer">Open Wallet Handoff ↗</a></div>'
        : "") +
      "</div>"
    );
  }

  if (card.type === "order_intent" && card.intent) {
    const it = card.intent;
    const jsonStr = JSON.stringify(it, null, 2);
    const copyId = "intent_" + Math.random().toString(36).slice(2, 8);
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Unsigned Order Intent</span><span>' +
      esc(it.intentId) +
      "</span></div>" +
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">Action</span><span class="kv-val ' +
      (it.side === "buy" ? "lime" : "down") +
      '">' +
      esc(it.side.toUpperCase() + " " + it.symbol) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Notional</span><span class="kv-val">$' +
      esc(it.usd) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Agent Fee</span><span class="kv-val">2 bps ($' +
      esc(it.agentFeeUsd) +
      ")</span></div>" +
      '<div class="kv-box"><span class="kv-label">Signed</span><span class="kv-val">FALSE (Wallet signs)</span></div>' +
      "</div>" +
      '<div class="handoff-bar">' +
      '<button type="button" class="btn-ghost btn-xs" data-copy-json="' +
      copyId +
      '">Copy Intent JSON</button>' +
      '<a class="handoff-link" href="' +
      esc(it.walletHandoff?.url || "#") +
      '" target="_blank" rel="noreferrer">Open Wallet Handoff ↗</a>' +
      "</div>" +
      '<pre id="' +
      copyId +
      '" hidden>' +
      esc(jsonStr) +
      "</pre></div>"
    );
  }

  if (card.type === "paper_fill" && card.fill) {
    const f = card.fill;
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Paper Fill Receipt</span><span>PAPER ONLY</span></div>' +
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">Market</span><span class="kv-val lime">' +
      esc(f.side.toUpperCase() + " " + f.symbol) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Entry</span><span class="kv-val">' +
      esc(fmtUsd(f.entryPriceUsd)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Quantity</span><span class="kv-val">' +
      esc(Number(f.quantity).toFixed(6)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">R:R</span><span class="kv-val">' +
      esc(f.risk?.rewardToRisk != null ? f.risk.rewardToRisk + "R" : "—") +
      "</span></div>" +
      "</div></div>"
    );
  }

  if (card.type === "wallet" && card.wallet) {
    const w = card.wallet;
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Solana Wallet (Read-Only)</span><span>' +
      esc(w.address.slice(0, 6) + "…" + w.address.slice(-4)) +
      "</span></div>" +
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">SOL</span><span class="kv-val">' +
      esc(Number(w.sol).toFixed(4)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">USDC</span><span class="kv-val lime">$' +
      esc(Number(w.usdc).toFixed(2)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Marked Total</span><span class="kv-val">$' +
      esc(Number(w.totalMarkedUsd).toFixed(2)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Custody</span><span class="kv-val">None</span></div>' +
      "</div></div>"
    );
  }

  if (card.type === "mcp_catalog") {
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>External Agent MCP Surface</span><span>' +
      (card.tools || []).length +
      " tools</span></div>" +
      '<div class="tool-pills">' +
      (card.tools || []).map((t) => '<span class="tool-pill ok">' + esc(t.name) + "</span>").join("") +
      "</div></div>"
    );
  }

  if (card.type === "snapshot" && card.snapshot) {
    const s = card.snapshot;
    return (
      '<div class="data-card">' +
      '<div class="data-card-title"><span>Market Snapshot</span><span>' +
      esc(s.venue || "—") +
      "</span></div>" +
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">Symbol</span><span class="kv-val lime">' +
      esc(s.symbol || s.query) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Price</span><span class="kv-val">' +
      esc(fmtUsd(s.priceUsd)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Signable</span><span class="kv-val">' +
      (s.signable ? "Wallet signs" : "Price only") +
      "</span></div>" +
      "</div></div>"
    );
  }

  return "";
}

function appendMessage(role, text, opts = {}) {
  const feed = el("chatFeed");
  const node = document.createElement("div");
  node.className = "msg " + (role === "user" ? "msg-user" : "msg-agent");
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  if (role === "user") {
    node.innerHTML = '<p class="msg-text">' + esc(text) + "</p>";
  } else {
    const engineTag = opts.engine
      ? '<span class="msg-engine' + (opts.engine === "model" ? " is-model" : "") + '">' +
        esc(opts.engine === "model" ? "AI MODEL" + (opts.modelName ? " · " + opts.modelName : "") : opts.engine === "model_unavailable" ? "AI MODEL UNAVAILABLE" : "COMMAND ROUTER") +
        "</span>"
      : "";
    const pills = (opts.toolCalls || [])
      .map((tc) => '<span class="tool-pill ' + (tc.ok ? "ok" : "err") + '">' + esc(tc.name) + " · " + tc.ms + "ms</span>")
      .join("");
    node.innerHTML =
      '<div class="msg-head"><span class="msg-role-agent">SENDA AGENT</span>' + engineTag + "<span>" +
      esc(time) +
      "</span></div>" +
      '<p class="msg-text">' +
      esc(text) +
      "</p>" +
      (pills ? '<div class="tool-pills">' + pills + "</div>" : "") +
      renderCardHtml(opts.card);
  }

  feed.appendChild(node);
  node.querySelectorAll("[data-copy-json]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pre = el(btn.dataset.copyJson);
      if (pre && navigator.clipboard) {
        await navigator.clipboard.writeText(pre.textContent || "");
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy Intent JSON"), 1400);
      }
    });
  });
  if (opts.keepTop) { feed.scrollTop = 0; } else { feed.scrollTop = feed.scrollHeight; }
}

async function sendChat(message) {
  const trimmed = String(message || "").trim();
  if (!trimmed) return;
  appendMessage("user", trimmed);
  el("chatInput").value = "";
  el("sendBtn").disabled = true;
  try {
    const m = currentMarket();
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: trimmed,
        context: {
          selectedSymbol: m?.symbol || "SOL",
          wallet: state.walletAddress || undefined,
          history: state.chatHistory.slice(-12),
        },
      }),
    });
    const data = await res.json();
    const reply = data.reply || data.error || "No response.";
    if (data.model) renderModelStatus(data.model, data.modelStatus);
    appendMessage("agent", reply, {
      toolCalls: data.toolCalls || [],
      card: data.card,
      engine: data.engine === "model" ? (data.modelStatus && data.modelStatus !== "ready" ? "model_unavailable" : "model") : data.engine,
      modelName: data.engine === "model" ? data.modelName || data.model?.model : null,
    });
    if (data.ok !== false && data.reply) {
      state.chatHistory.push({ role: "user", content: trimmed }, { role: "assistant", content: String(reply) });
      if (state.chatHistory.length > 24) state.chatHistory = state.chatHistory.slice(-24);
    }
    if (data.card?.type === "paper_fill" && data.card.fill) {
      state.blotter.unshift(data.card.fill);
      saveBlotter();
      renderBlotter();
    }
  } catch (err) {
    appendMessage("agent", "Agent request failed: " + (err instanceof Error ? err.message : "Network error"));
  } finally {
    el("sendBtn").disabled = false;
  }
}

function renderModelStatus(model, turnStatus) {
  if (!model) return;
  state.model = model;
  const chip = el("modelStatusChip");
  const banner = el("modelBanner");
  const on = Boolean(model.connected);
  if (chip) {
    chip.textContent = on ? "AI model: " + (model.model || "connected") : "AI model: not connected";
    chip.classList.toggle("is-on", on);
    chip.classList.toggle("is-off", !on);
    chip.title = model.note || "";
  }
  if (banner) {
    banner.hidden = false;
    banner.classList.toggle("is-on", on);
    if (!on) {
      banner.textContent = "AI model not connected. Messages are answered by the Senda command router using live MCP tools, not by a language model.";
    } else if (turnStatus && turnStatus !== "ready") {
      banner.textContent = "AI model " + (model.model || "") + " is configured but " + (turnStatus === "invalid" ? "its last reply was withheld by Senda's checks" : "unavailable right now") + ". No model reply is invented.";
    } else {
      banner.textContent = "AI model connected: " + (model.model || "") + ". It answers through Senda MCP tools; prices come from tool results. Slash commands still use the command router.";
    }
  }
}

async function loadModelStatus() {
  try {
    const res = await fetch("/api/model");
    const data = await res.json();
    renderModelStatus(data);
  } catch {
    renderModelStatus({ connected: false, note: "Model status unavailable." });
  }
}

async function loadResearch(query = "") {
  const body = el("researchBody");
  try {
    const res = await fetch("/api/research?q=" + encodeURIComponent(query));
    const data = await res.json();

    const externalProviders = (data.providers || []).filter((p) => p.id !== "public_market_tape");
    const hasExternal = externalProviders.some((p) => p.configured);

    let html = "";
    if (!hasExternal) {
      html +=
        '<div class="provider-alert">' +
        '<div class="provider-alert-head"><span>External Web &amp; News Research</span><span>UNAVAILABLE</span></div>' +
        "<p>No external web-research or event-intelligence API key is configured on this instance. Senda never invents headlines. Configure one of the services below to enable live web/event briefs:</p>" +
        '<div class="provider-list">' +
        externalProviders
          .map(
            (p) =>
              '<div class="provider-row"><span>' +
              esc(p.name) +
              '</span><span class="tag-unavail">UNAVAILABLE</span></div>',
          )
          .join("") +
        "</div></div>";
    } else {
      html +=
        '<div class="data-card"><div class="data-card-title"><span>Research Providers</span><span class="tag-live">ACTIVE</span></div>' +
        '<div class="provider-list">' +
        (data.providers || [])
          .map(
            (p) =>
              '<div class="provider-row"><span>' +
              esc(p.name) +
              '</span><span class="' +
              (p.configured ? "tag-live" : "tag-unavail") +
              '">' +
              esc(p.status.toUpperCase()) +
              "</span></div>",
          )
          .join("") +
        "</div></div>";
    }

    const preSignals = data.liveTape?.prestockSignals || [];
    if (preSignals.length) {
      html +=
        '<div><div class="signal-group-title">Live PreStocks Mark vs Print Spread (prestocks.com)</div><div class="signal-list">' +
        preSignals
          .map((s) => {
            const cls = (s.premiumPct || 0) >= 0 ? "lime" : "down";
            return (
              '<div class="signal-item" data-research-sym="PRE:' +
              esc(s.symbol) +
              '">' +
              '<div class="signal-left"><span class="signal-sym">' +
              esc(s.symbol) +
              '</span><span class="signal-src">' +
              esc(s.name) +
              " · mark " +
              esc(fmtUsd(s.markUsd)) +
              "</span></div>" +
              '<div class="signal-right"><div>' +
              esc(fmtUsd(s.priceUsd)) +
              '</div><div class="kv-val ' +
              cls +
              '" style="font-size:11px">' +
              esc(fmtPct(s.premiumPct)) +
              "</div></div></div>"
            );
          })
          .join("") +
        "</div></div>";
    }

    const movers = data.liveTape?.tapeMovers || [];
    if (movers.length) {
      html +=
        '<div><div class="signal-group-title">Live Chain Tape 24h Movers (Jupiter / DefiLlama)</div><div class="signal-list">' +
        movers
          .map((m) => {
            const cls = (m.change24hPct || 0) >= 0 ? "lime" : "down";
            return (
              '<div class="signal-item" data-research-sym="' +
              esc(m.symbol) +
              '">' +
              '<div class="signal-left"><span class="signal-sym">' +
              esc(m.symbol) +
              '</span><span class="signal-src">' +
              esc(m.source) +
              " · " +
              esc(m.venue) +
              "</span></div>" +
              '<div class="signal-right"><div>' +
              esc(fmtUsd(m.priceUsd)) +
              '</div><div class="kv-val ' +
              cls +
              '" style="font-size:11px">' +
              esc(fmtPct(m.change24hPct)) +
              "</div></div></div>"
            );
          })
          .join("") +
        "</div></div>";
    }

    body.innerHTML = html || '<div class="empty-state">No live tape rows matched that filter.</div>';

    body.querySelectorAll("[data-research-sym]").forEach((row) => {
      row.addEventListener("click", () => {
        const key = row.dataset.researchSym;
        if (state.markets.some((m) => m.key === key)) {
          state.selectedKey = key;
          el("marketSelect").value = key;
          renderSelectedMarket();
        }
      });
    });
  } catch {
    body.innerHTML = '<div class="empty-state">Research endpoint unreachable.</div>';
  }
}

async function runLiveQuote() {
  const m = currentMarket();
  const usd = Number(el("sizeInput").value);
  const box = el("quoteReceipt");
  if (!m || !(usd > 0)) return;
  box.hidden = false;
  box.textContent = "Fetching live quote from Senda MCP…";

  try {
    const toolName = m.venue === "lifi" ? "quote_evm" : "quote_swap";
    const args = m.venue === "lifi" ? { tape: m.tape || m.symbol, usd, side: state.side } : { mint: m.mint, usd, side: state.side };
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: toolName, arguments: args }),
    });
    const out = await res.json();
    if (!out.ok) {
      box.innerHTML = '<span style="color:var(--down)">Quote unavailable: ' + esc(out.error) + "</span>";
      return;
    }
    const q = out.data;
    box.innerHTML =
      "<div><strong>LIVE QUOTE (" +
      esc(m.symbol) +
      " " +
      esc(state.side.toUpperCase()) +
      " $" +
      esc(usd) +
      ")</strong></div>" +
      "<div>Out: " +
      esc(q.out != null ? Number(q.out).toFixed(6) : q.toAmount || "—") +
      " · Impact: " +
      esc(q.priceImpactPct != null ? q.priceImpactPct + "%" : "—") +
      " · Slippage: " +
      esc(q.slippageBps ?? 100) +
      " bps</div>" +
      '<div style="color:var(--subtle);margin-top:3px">Quote-only. Wallet still signs; no transaction built.</div>';
  } catch (err) {
    box.innerHTML = '<span style="color:var(--down)">Quote failed: ' + esc(err.message) + "</span>";
  }
}

async function runExecuteTicket() {
  const m = currentMarket();
  const usd = Number(el("sizeInput").value);
  const box = el("quoteReceipt");
  if (!m || !(usd > 0)) return;
  box.hidden = false;

  if (state.execMode === "paper") {
    box.textContent = "Simulating paper fill…";
    const sl = Number(el("slInput").value) || undefined;
    const tp = Number(el("tpInput").value) || undefined;
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "paper_simulate_order",
        arguments: {
          symbol: m.symbol,
          mint: m.mint || undefined,
          side: state.side,
          usd,
          stopLossPct: sl,
          takeProfitPct: tp,
        },
      }),
    });
    const out = await res.json();
    if (!out.ok) {
      box.innerHTML = '<span style="color:var(--down)">Paper fill failed: ' + esc(out.error) + "</span>";
      return;
    }
    const f = out.data;
    state.blotter.unshift(f);
    saveBlotter();
    renderBlotter();
    box.innerHTML =
      '<div style="color:var(--lime)"><strong>PAPER FILL RECORDED</strong> · ' +
      esc(f.side.toUpperCase() + " " + f.symbol) +
      "</div>" +
      "<div>Entry " +
      esc(fmtUsd(f.entryPriceUsd)) +
      " · Qty " +
      esc(Number(f.quantity).toFixed(6)) +
      " · Fee $" +
      esc(f.feeUsd) +
      " (2 bps)</div>" +
      "<div>SL " +
      esc(fmtUsd(f.risk?.stopPriceUsd)) +
      " · TP " +
      esc(fmtUsd(f.risk?.targetPriceUsd)) +
      " · R:R " +
      esc(f.risk?.rewardToRisk ?? "—") +
      "R</div>";
    appendMessage("agent", "Recorded PAPER " + f.side.toUpperCase() + " $" + f.notionalUsd + " " + f.symbol + " from the Execution Desk.", {
      card: { type: "paper_fill", fill: f },
    });
  } else {
    box.textContent = "Building unsigned order intent…";
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "build_order_intent",
        arguments: {
          symbol: m.symbol,
          mint: m.mint || undefined,
          tape: m.tape || undefined,
          side: state.side,
          usd,
          wallet: state.walletAddress || undefined,
          mode: "sign_intent",
        },
      }),
    });
    const out = await res.json();
    if (!out.ok) {
      box.innerHTML = '<span style="color:var(--down)">Intent failed: ' + esc(out.error) + "</span>";
      return;
    }
    const it = out.data;
    box.innerHTML =
      '<div style="color:var(--lime)"><strong>UNSIGNED INTENT READY</strong> · ' +
      esc(it.intentId) +
      "</div>" +
      "<div>Venue: " +
      esc(it.venue.toUpperCase()) +
      " · Fee: 2 bps ($" +
      esc(it.agentFeeUsd) +
      ') · <a class="handoff-link" href="' +
      esc(it.walletHandoff?.url || "#") +
      '" target="_blank" rel="noreferrer">Open Wallet Handoff ↗</a></div>';
    appendMessage("agent", "Built unsigned order intent " + it.intentId + " from the Execution Desk. Wallet still has to sign.", {
      card: { type: "order_intent", intent: it },
    });
  }
}

async function loadWallet(address) {
  const addr = String(address || "").trim();
  const readout = el("walletReadout");
  if (!addr) return;
  readout.textContent = "Reading Solana RPC…";
  try {
    const res = await fetch("/api/agent", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "wallet_account", arguments: { address: addr } }),
    });
    const out = await res.json();
    if (!out.ok) {
      readout.innerHTML = '<span style="color:var(--down)">' + esc(out.error) + "</span>";
      return;
    }
    state.walletAddress = addr;
    el("walletBtnLabel").textContent = addr.slice(0, 4) + "…" + addr.slice(-4);
    const w = out.data;
    readout.className = "";
    readout.innerHTML =
      '<div class="kv-grid">' +
      '<div class="kv-box"><span class="kv-label">SOL</span><span class="kv-val">' +
      esc(Number(w.sol).toFixed(4)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">USDC</span><span class="kv-val lime">$' +
      esc(Number(w.usdc).toFixed(2)) +
      "</span></div>" +
      '<div class="kv-box"><span class="kv-label">Marked USD</span><span class="kv-val">$' +
      esc(Number(w.totalMarkedUsd).toFixed(2)) +
      "</span></div>" +
      "</div>";
  } catch (err) {
    readout.innerHTML = '<span style="color:var(--down)">Wallet read failed: ' + esc(err.message) + "</span>";
  }
}

async function loadMcpTools() {
  try {
    const res = await fetch("/api/agent");
    const data = await res.json();
    state.mcpTools = data.tools || [];
    el("mcpCount").textContent = String(state.mcpTools.length);
    el("agentStatusChip").textContent = state.mcpTools.length + " MCP tools ready";
    el("mcpToolsList").innerHTML = state.mcpTools
      .map(
        (t) =>
          '<div class="mcp-tool-card"><div class="mcp-tool-name">' +
          esc(t.name) +
          '</div><div class="mcp-tool-desc">' +
          esc(t.description) +
          "</div></div>",
      )
      .join("");
  } catch {
    // ignore
  }
}

function wireEvents() {
  el("chatForm").addEventListener("submit", (e) => {
    e.preventDefault();
    void sendChat(el("chatInput").value);
  });
  el("clearChatBtn").addEventListener("click", () => {

    state.chatHistory = [];
    el("chatFeed").innerHTML = "";
    appendMessage("agent", "Session cleared. Senda Agent Desk is active in Paper & Quote-Only mode.");
  });

  el("quickPrompts").querySelectorAll("[data-prompt]").forEach((btn) => {
    btn.addEventListener("click", () => void sendChat(btn.dataset.prompt));
  });

  el("marketSelect").addEventListener("change", (e) => {
    state.selectedKey = e.target.value;
    renderSelectedMarket();
  });

  document.querySelectorAll("[data-exec-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.execMode = btn.dataset.execMode;
      document.querySelectorAll("[data-exec-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
      el("paperRiskRow").hidden = state.execMode !== "paper";
      el("executeBtn").textContent = state.execMode === "paper" ? "Execute Paper Fill" : "Build Unsigned Intent";
    });
  });

  document.querySelectorAll("[data-side]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.side = btn.dataset.side;
      document.querySelectorAll("[data-side]").forEach((b) => b.classList.toggle("is-active", b === btn));
    });
  });

  document.querySelectorAll("[data-size]").forEach((btn) => {
    btn.addEventListener("click", () => {
      el("sizeInput").value = btn.dataset.size;
      document.querySelectorAll("[data-size]").forEach((b) => b.classList.toggle("is-active", b === btn));
    });
  });

  el("slInput").addEventListener("input", updateRiskReadout);
  el("tpInput").addEventListener("input", updateRiskReadout);
  el("quoteBtn").addEventListener("click", () => void runLiveQuote());
  el("executeBtn").addEventListener("click", () => void runExecuteTicket());

  document.querySelectorAll("[data-desk-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.deskTab;
      document.querySelectorAll("[data-desk-tab]").forEach((b) => b.classList.toggle("is-active", b === btn));
      el("blotterPane").hidden = tab !== "blotter";
      el("walletPane").hidden = tab !== "wallet";
    });
  });

  el("loadWalletBtn").addEventListener("click", () => void loadWallet(el("walletAddressInput").value));
  el("walletBtn").addEventListener("click", () => {
    document.querySelector('.mobile-tab[data-mobile-view="trade"]')?.click();
    document.querySelector('[data-desk-tab="wallet"]')?.click();
    el("walletAddressInput").focus();
  });

  el("refreshResearchBtn").addEventListener("click", () => {
    state.researchCountdown = 45;
    void loadResearch(el("researchFilter").value);
  });

  let filterTimer = null;
  el("researchFilter").addEventListener("input", () => {
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => void loadResearch(el("researchFilter").value), 250);
  });

  el("mcpBtn").addEventListener("click", () => (el("mcpModal").hidden = false));
  el("closeMcpModal").addEventListener("click", () => (el("mcpModal").hidden = true));
  el("mcpModal").addEventListener("click", (e) => {
    if (e.target === el("mcpModal")) el("mcpModal").hidden = true;
  });

  document.querySelectorAll("[data-copy-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pre = el(btn.dataset.copyTarget);
      if (pre && navigator.clipboard) {
        await navigator.clipboard.writeText(pre.textContent || "");
        btn.textContent = "Copied";
        setTimeout(() => (btn.textContent = "Copy"), 1200);
      }
    });
  });

  document.querySelectorAll("[data-mobile-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const view = btn.dataset.mobileView;
      document.querySelectorAll("[data-mobile-view]").forEach((b) => b.classList.toggle("is-active", b === btn));
      document.querySelector(".workstation").dataset.activeMobile = view;
    });
  });
}

async function boot() {
  wireEvents();
  updateRiskReadout();
  renderBlotter();

  const [mkt] = await Promise.all([loadMarkets(), loadResearch(""), loadMcpTools(), loadModelStatus()]);
  appendMessage(
    "agent",
    "Senda Agent Desk is live. Paper Trade & Quote-Only Unsigned Order Intent modes are active — Senda never holds keys and never signs on your behalf.",
    mkt
      ? {
          keepTop: true,
          toolCalls: [
            { name: "chain_tape", ok: Boolean(mkt.tape?.ok), ms: 0 },
            { name: "list_prints", ok: (mkt.prints || []).length > 0, ms: 0 },
          ],
          card: {
            type: "tape",
            rows: (mkt.tape?.rows || []).filter((r) => !["USDC", "USDT", "PYUSD"].includes(String(r.symbol))).slice(0, 6),
            prints: (mkt.prints || []).slice(0, 5),
          },
        }
      : {},
  );

  setInterval(() => {
    state.researchCountdown -= 1;
    if (state.researchCountdown <= 0) {
      state.researchCountdown = 45;
      void loadResearch(el("researchFilter").value);
      void loadMarkets();
    }
    el("researchSyncBadge").textContent = "Auto-sync " + state.researchCountdown + "s";
  }, 1000);
}

void boot();
