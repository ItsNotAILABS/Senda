/** A read. A page, a Solana account, a signature, or a public search. Nothing is signed. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { askNode } from "@/lib/solana-nodes";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

function publicUrl(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const host = url.hostname;
    if (host === "localhost" || host.endsWith(".local") || /^(127\.|10\.|192\.168\.|0\.|169\.254\.)/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

function textOf(html: string, cap = 12000): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, cap);
}

async function page(url: URL): Promise<string> {
  const res = await fetch(url, { headers: { accept: "text/html,application/json", "user-agent": "Senda" }, signal: AbortSignal.timeout(8_000) });
  if (!res.ok) return `${url.hostname} answered ${res.status}.`;
  const body = await res.text();
  const text = textOf(body);
  return text || `${url.hostname} returned a page with no readable text.`;
}

export type NetHit = { title: string; url: string; text: string };

function hostOk(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (/^(127\.|10\.|192\.168\.|0\.|169\.254\.|172\.(1[6-9]|2\d|3[0-1])\.)/.test(host)) return false;
  return true;
}

type Ddg = {
  AbstractText?: string;
  Heading?: string;
  AbstractURL?: string;
  RelatedTopics?: Array<{ Text?: string; FirstURL?: string; Topics?: Array<{ Text?: string; FirstURL?: string }> }>;
};

function hitsFrom(body: Ddg): NetHit[] {
  const hits: NetHit[] = [];
  if (body.AbstractText && body.AbstractURL) hits.push({ title: body.Heading || "Summary", url: body.AbstractURL, text: body.AbstractText });
  for (const row of body.RelatedTopics || []) {
    if (row.FirstURL && row.Text) hits.push({ title: row.Text.slice(0, 90), url: row.FirstURL, text: row.Text });
    for (const sub of row.Topics || []) {
      if (sub.FirstURL && sub.Text) hits.push({ title: sub.Text.slice(0, 90), url: sub.FirstURL, text: sub.Text });
    }
    if (hits.length >= 6) break;
  }
  return hits.slice(0, 6);
}

function ddgLinks(html: string): NetHit[] {
  const hits: NetHit[] = [];
  const re = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html)) && hits.length < 8) {
    let href = match[1];
    const uddg = href.match(/[?&]uddg=([^&]+)/);
    if (uddg) {
      try {
        href = decodeURIComponent(uddg[1]);
      } catch {
        href = uddg[1];
      }
    }
    if (!href.startsWith("https://")) continue;
    const title = match[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 140);
    if (title) hits.push({ title, url: href, text: title });
  }
  return hits;
}

async function wikiLinks(q: string): Promise<NetHit[]> {
  const res = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&limit=5&format=json&search=${encodeURIComponent(q)}`, {
    headers: { accept: "application/json", "user-agent": "SendaDesk/1.0" },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!res?.ok) return [];
  const body = (await res.json()) as [string, string[], string[], string[]];
  const titles = body[1] || [];
  const urls = body[3] || [];
  return titles
    .map((title, i) => ({ title, url: urls[i] || "", text: title }))
    .filter((hit) => hit.url.startsWith("https://"))
    .slice(0, 5);
}

async function liveSearch(q: string): Promise<{ text: string; hits: NetHit[] }> {
  const hits: NetHit[] = [];
  const seen = new Set<string>();
  function take(row: NetHit) {
    if (!row.url.startsWith("https://") || seen.has(row.url)) return;
    seen.add(row.url);
    hits.push(row);
  }
  const instant = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, {
    headers: { accept: "application/json", "user-agent": "SendaDesk/1.0" },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (instant?.ok) for (const row of hitsFrom((await instant.json()) as Ddg)) take(row);
  for (const row of await wikiLinks(q)) take(row);
  if (hits.length < 4) {
    const page = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`, {
      headers: { accept: "text/html", "user-agent": "SendaDesk/1.0" },
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    if (page?.ok) {
      const html = await page.text();
      if (!html.includes("anomaly-modal")) for (const row of ddgLinks(html)) take(row);
    }
  }
  const list = hits.slice(0, 8);
  return {
    text: list.length ? list.map((hit) => `${hit.title}\n${hit.url}`).join("\n") : `No public links for “${q}”.`,
    hits: list,
  };
}

const ARENA_AMOUNTS = new Set([5000, 10000, 50000, 100000, 1000000]);

export async function openPartner(input: { name: string; amount: number; link: string }): Promise<{ signs: false; op: string; status?: number; url?: string; text: string; hits: NetHit[] }> {
  const url = publicUrl(input.link.trim());
  if (!url || url.hostname !== "paper-arena.senda-ai.trade") {
    return { signs: false, op: "arena", text: "Paste the Paper Arena link in the command. This machine does not open an account on a host you did not send.", hits: [] };
  }
  if (!ARENA_AMOUNTS.has(input.amount)) {
    return { signs: false, op: "arena", text: "The bankroll has to be 5000, 10000, 50000, 100000, or 1000000. Those are the amounts that API accepts.", hits: [] };
  }
  const name = input.name.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32);
  if (name.length < 2) return { signs: false, op: "arena", text: "Name the account. Letters, numbers, dot, dash.", hits: [] };
  return publicNet({
    op: "post",
    q: "https://paper-arena.senda-ai.trade/api/v1/accounts",
    body: JSON.stringify({ name, start_amount: input.amount }),
  });
}

async function readPublic(url: URL, init: RequestInit, hops = 4): Promise<{ status: number; finalUrl: string; kind: string; text: string }> {
  const res = await fetch(url, { ...init, redirect: "manual" });
  if (res.status >= 300 && res.status < 400 && hops > 0 && (init.method || "GET") === "GET") {
    const loc = res.headers.get("location");
    if (!loc) return { status: res.status, finalUrl: url.toString(), kind: "text", text: "That link redirected and named no next address." };
    const next = new URL(loc, url);
    if (!hostOk(next)) return { status: res.status, finalUrl: url.toString(), kind: "text", text: "The redirect left the public web. This call stopped." };
    return readPublic(next, { ...init, method: "GET", body: undefined }, hops - 1);
  }
  const kind = (res.headers.get("content-type") || "text").split(";")[0].trim();
  const raw = (await res.text()).slice(0, 200_000);
  const text = kind.includes("json") || kind.startsWith("text/plain") ? raw.slice(0, 12000) : textOf(raw);
  return { status: res.status, finalUrl: url.toString(), kind, text: text || `${url.hostname} returned nothing readable.` };
}
export async function publicNet(input: { op: "web" | "get" | "post" | "put" | "patch" | "delete" | "pull"; q: string; body?: string; authorization?: string }): Promise<{ signs: false; op: string; status?: number; url?: string; text: string; hits: NetHit[] }> {
  const q = input.q.trim();
  if (input.op === "web") {
    const found = await liveSearch(q);
    return { signs: false, op: "web", text: found.text, hits: found.hits };
  }
  const url = publicUrl(q);
  if (!url || !hostOk(url)) return { signs: false, op: input.op, text: "That has to be a public https link. A private address is not a link.", hits: [] };
  const method = input.op === "post" || input.op === "put" || input.op === "patch" || input.op === "delete" ? input.op.toUpperCase() : "GET";
  const headers: Record<string, string> = { accept: "text/html,application/json,text/plain,*/*", "user-agent": "SendaDesk/1.0" };
  const auth = (input.authorization || "").replace(/[\r\n]/g, "").slice(0, 400);
  if (auth) headers.authorization = auth.toLowerCase().startsWith("bearer ") ? auth : `Bearer ${auth}`;
  const init: RequestInit = { method, headers, signal: AbortSignal.timeout(12_000) };
  if (method !== "GET" && method !== "DELETE") {
    const raw = (input.body || "").slice(0, 16_000);
    headers["content-type"] = raw.trim().startsWith("{") || raw.trim().startsWith("[") ? "application/json" : "text/plain";
    init.body = raw;
  }
  try {
    const read = await readPublic(url, init);
    return { signs: false, op: input.op, status: read.status, url: read.finalUrl, text: `${read.status} ${read.kind}\n${read.text}`, hits: [] };
  } catch (error) {
    return { signs: false, op: input.op, url: url.toString(), text: error instanceof Error ? error.message : "That host did not answer.", hits: [] };
  }
}

export const agentNet = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      op: z.enum(["web", "get", "post", "put", "patch", "delete", "pull"]),
      q: z.string().min(2).max(500),
      body: z.string().max(16000).optional(),
      authorization: z.string().max(400).optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => publicNet(data));

async function account(address: string): Promise<string> {
  const [sol, usdc] = await Promise.all([
    askNode("getBalance", [address]),
    askNode("getTokenAccountsByOwner", [address, { mint: USDC }, { encoding: "jsonParsed" }]),
  ]);
  const lamports = Number((sol.result as { value?: number })?.value || 0);
  const rows = ((usdc.result as { value?: Array<{ account?: { data?: { parsed?: { info?: { tokenAmount?: { uiAmount?: number | null } } } } } }> })?.value) || [];
  const usd = rows.reduce((sum, row) => sum + (row.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0), 0);
  return `${address}\n${(lamports / 1e9).toFixed(4)} SOL · ${usd.toFixed(2)} USDC\nRead from ${sol.via}. This is not a signature.`;
}

async function signature(sig: string): Promise<string> {
  const row = await askNode("getTransaction", [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]);
  const tx = row.result as { slot?: number; meta?: { err?: unknown; fee?: number } } | null;
  if (!tx) return "That signature is not on the node that answered. It may be too new, or it is not this cluster.";
  const fee = tx.meta?.fee != null ? `${tx.meta.fee} lamports` : "no fee";
  const err = tx.meta?.err ? "It failed." : "It landed.";
  return `${sig.slice(0, 12)}… slot ${tx.slot ?? "—"}. ${err} Fee ${fee}. Read from ${row.via}. The other chain, if this was a bridge, is not settled by this read.`;
}

export const agentLook = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ q: z.string().min(2).max(400) }).parse(input))
  .handler(async ({ data }): Promise<string> => {
    const q = data.q.trim();
    const url = publicUrl(q);
    if (url) return page(url);
    if (/^[1-9A-HJ-NP-Za-km-z]{86,90}$/.test(q)) return signature(q);
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(q)) return account(q);
    const price = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`, {
      headers: { accept: "application/json", "user-agent": "Senda" },
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    let chain = "";
    if (price?.ok) {
      const rows = (await price.json()) as Array<{ symbol?: string; name?: string; usdPrice?: number; id?: string }>;
      const hit = Array.isArray(rows) ? rows[0] : null;
      if (hit?.usdPrice) chain = `${hit.symbol || q} ${hit.name || ""} $${Number(hit.usdPrice).toLocaleString("en-US", { maximumFractionDigits: 6 })}. Mint ${hit.id || "—"}.`;
    }
    const web = await publicNet({ op: "web", q }).catch(() => ({ signs: false as const, op: "web", text: "The public search did not answer.", hits: [] as NetHit[] }));
    return [chain, web.text].filter(Boolean).join("\n");
  });
