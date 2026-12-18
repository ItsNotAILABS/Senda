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

function textOf(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 900);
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

export async function publicNet(input: { op: "web" | "get" | "post"; q: string; body?: string }): Promise<{ signs: false; op: string; status?: number; url?: string; text: string; hits: NetHit[] }> {
  const q = input.q.trim();
  if (input.op === "web") {
    const res = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(q)}&format=json&no_html=1&skip_disambig=1`, {
      headers: { accept: "application/json", "user-agent": "Senda" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return { signs: false, op: "web", text: "The public search did not answer.", hits: [] };
    const hits = hitsFrom((await res.json()) as Ddg);
    return { signs: false, op: "web", text: hits.length ? hits.map((hit) => hit.title).join("\n") : `No public links for “${q}”.`, hits };
  }
  const url = publicUrl(q);
  if (!url || !hostOk(url)) return { signs: false, op: input.op, text: "That has to be a public https link.", hits: [] };
  const init: RequestInit = {
    method: input.op === "post" ? "POST" : "GET",
    headers: { accept: "text/html,application/json,text/plain", "user-agent": "Senda" },
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
  };
  if (input.op === "post") {
    const raw = (input.body || "").slice(0, 4000);
    (init.headers as Record<string, string>)["content-type"] = raw.trim().startsWith("{") || raw.trim().startsWith("[") ? "application/json" : "text/plain";
    init.body = raw;
  }
  const res = await fetch(url, init);
  if (res.status >= 300 && res.status < 400) return { signs: false, op: input.op, status: res.status, url: url.toString(), text: "That link redirected. Open the address it names. This call does not follow it.", hits: [] };
  const body = await res.text();
  const text = textOf(body) || `${url.hostname} returned nothing readable.`;
  return { signs: false, op: input.op, status: res.status, url: url.toString(), text, hits: [] };
}

export const agentNet = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      op: z.enum(["web", "get", "post"]),
      q: z.string().min(2).max(500),
      body: z.string().max(4000).optional(),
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
