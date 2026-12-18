import { parsePlay } from "@/lib/playbook";

/** A strategy written from the book. It does not sign. Phantom signs after it is deployed to an account. */

export type ResearchRow = {
  symbol: string;
  last: number;
  premium: number | null;
  liquidity: number;
  change24h: number | null;
};

export type ResearchStrategy = {
  id: string;
  name: string;
  symbol: string;
  side: "buy" | "sell";
  usd: number;
  thesis: string;
  rule: string;
  account: string;
  status: "draft" | "deployed";
  riskPct: number;
  markPct: number | null;
  at: number;
  mint?: string;
  sim?: {
    trades: number;
    winRate: number;
    expectancyR: number;
    profitFactor: number;
    maxDdR: number;
    tradable: boolean;
    span: string;
  } | null;
};

export type ResearchTurn = {
  findings: string[];
  strategy: ResearchStrategy | null;
};

const KEY = "senda.research.v1";

function money(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(3)}`;
}

function gap(p: number | null): string {
  if (p == null || !Number.isFinite(p)) return "no mark";
  return `${p >= 0 ? "+" : ""}${(p * 100).toFixed(1)}% versus the mark`;
}

function titleOf(text: string, fallback: string): string {
  const named = text.match(/\b(?:call it|name it|named|name this|name)\s+([A-Za-z][A-Za-z0-9][A-Za-z0-9 ]{0,28})/i);
  const raw = named?.[1]?.replace(/\b(and|then|on|for|with|please)\b.*$/i, "").trim();
  return (raw && raw.length > 1 ? raw : fallback).slice(0, 32);
}

function dollars(text: string, cap: number): number {
  const hit = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  const n = hit ? Number(hit[1]) : Math.min(25, cap);
  return Math.min(cap, Math.max(1, Number.isFinite(n) ? n : Math.min(25, cap)));
}

export function listResearch(): ResearchStrategy[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(window.localStorage.getItem(KEY) || "[]") as ResearchStrategy[];
    if (!Array.isArray(rows)) return [];
    return rows.map((row) => ({
      ...row,
      riskPct: row.riskPct > 0 ? row.riskPct : 1,
      markPct: row.markPct ?? null,
    }));
  } catch {
    return [];
  }
}

export function saveResearch(row: ResearchStrategy): ResearchStrategy {
  const next = [row, ...listResearch().filter((item) => item.id !== row.id)].slice(0, 24);
  window.localStorage.setItem(KEY, JSON.stringify(next));
  return row;
}

function live(book: ResearchRow[]): ResearchRow[] {
  return book.filter((row) => row.symbol && row.last > 0 && row.premium != null);
}

function findingsOf(book: ResearchRow[]): string[] {
  const rows = live(book);
  if (!rows.length) return ["Nothing on this book has a last price and a mark. No strategy."];
  const cheap = [...rows].sort((a, b) => (a.premium ?? 0) - (b.premium ?? 0))[0];
  const rich = [...rows].sort((a, b) => (b.premium ?? 0) - (a.premium ?? 0))[0];
  const lines = [
    `${cheap.symbol} is the cheap print. Last ${money(cheap.last)}, ${gap(cheap.premium)}.${cheap.liquidity > 0 ? ` Pool ${money(cheap.liquidity)}.` : ""}`,
  ];
  if (rich.symbol !== cheap.symbol) {
    lines.push(`${rich.symbol} is the rich print. Last ${money(rich.last)}, ${gap(rich.premium)}.`);
  }
  return lines;
}

function pick(text: string, book: ResearchRow[]): ResearchRow | null {
  const rows = live(book);
  const want = text.toLowerCase();
  const named = [...rows].sort((a, b) => b.symbol.length - a.symbol.length).find((row) => want.includes(row.symbol.toLowerCase()));
  if (named) return named;
  const sell = /\b(sell|rich|short|fade)\b/i.test(text);
  const pool = sell ? rows.filter((row) => (row.premium ?? 0) >= 0.02) : rows.filter((row) => (row.premium ?? 0) <= -0.02);
  const ranked = [...pool].sort((a, b) => (sell ? (b.premium ?? 0) - (a.premium ?? 0) : (a.premium ?? 0) - (b.premium ?? 0)));
  return ranked[0] ?? null;
}

/** Research from this turn. A strategy is only written when a name is actually off its mark, or they named one. */
export function researchTurn(text: string, book: ResearchRow[], cap: number): ResearchTurn {
  const findings = findingsOf(book);
  const riskHit = text.trim().match(/^(?:risk\s*)?(\d+(?:\.\d+)?)\s*%?$/i);
  if (riskHit) {
    const last = listResearch()[0] ?? null;
    const riskPct = Math.min(20, Math.max(0.25, Number(riskHit[1])));
    if (!last) return { findings: ["No strategy yet. Name a coin, or ask for the book."], strategy: null };
    const usd = Math.min(cap, Math.max(1, Math.round(cap * (riskPct / 100) * 100) / 100));
    const next = saveResearch({ ...last, riskPct, usd });
    return { findings: [`${last.name} risk is ${riskPct}%. Size $${usd.toFixed(2)}, ${riskPct}% of the $${cap} cap.`], strategy: next };
  }
  const again = /\b(trade|run|deploy)\b/i.test(text) && /\b(it|that|this|strategy)\b/i.test(text);
  if (again) {
    const last = listResearch()[0] ?? null;
    return { findings, strategy: last };
  }
  const row = pick(text, book);
  if (!row || row.premium == null) {
    return { findings: [...findings, "No name is 2% through its mark, and none was named. Nothing was written."], strategy: null };
  }
  const sell = /\b(sell|rich|short|fade)\b/i.test(text) && (row.premium ?? 0) > 0;
  const side: "buy" | "sell" = sell ? "sell" : "buy";
  const room = row.liquidity > 0 ? Math.floor(row.liquidity * 0.02 * 100) / 100 : cap;
  const usd = Math.min(dollars(text, cap), room > 0 ? room : cap);
  if (!(usd >= 1)) {
    return { findings: [...findings, `${row.symbol} is too thin for $1. Nothing was written.`], strategy: null };
  }
  const parsed = parsePlay(text, book.map((item) => item.symbol));
  const rule = "error" in parsed ? `${side === "buy" ? "Buy" : "Sell"} ${row.symbol} while it is ${gap(row.premium)}. Size $${usd}. Stop if the pool cannot take 2%.` : parsed.line;
  const name = titleOf(text, `${row.symbol} ${side === "buy" ? "discount" : "rich"}`);
  const day = row.change24h == null ? "" : ` Day ${row.change24h >= 0 ? "+" : ""}${row.change24h.toFixed(1)}%.`;
  const strategy: ResearchStrategy = {
    id: crypto.randomUUID(),
    name,
    symbol: row.symbol,
    side: "error" in parsed ? side : parsed.side,
    usd: "error" in parsed ? usd : Math.min(parsed.usd, cap),
    thesis: `${row.symbol} last ${money(row.last)}, ${gap(row.premium)}.${day} This is the book, not a forecast.`,
    rule,
    account: "",
    status: "draft",
    riskPct: 1,
    markPct: Math.round(row.premium * 1000) / 10,
    at: Date.now(),
  };
  return { findings, strategy: saveResearch(strategy) };
}
