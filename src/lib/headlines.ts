/** Public headlines. Titles and the publisher link. Nothing is invented. */

import { createServerFn } from "@tanstack/react-start";
import { readHost, writeHost } from "@/lib/host-dir";

export type NewsDesk = "crypto" | "finance" | "ai" | "commodities" | "names" | "macro";
export type Headline = { title: string; source: string; url: string; desk: NewsDesk; at: number; blurb: string; image: string; copy: string };

const FEEDS: Array<{ desk: NewsDesk; source: string; url: string }> = [
  { desk: "crypto", source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { desk: "crypto", source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
  { desk: "crypto", source: "Decrypt", url: "https://decrypt.co/feed" },
  { desk: "crypto", source: "The Block", url: "https://www.theblock.co/rss.xml" },
  { desk: "crypto", source: "CryptoSlate", url: "https://cryptoslate.com/feed/" },
  { desk: "crypto", source: "Bitcoin Magazine", url: "https://bitcoinmagazine.com/feed" },
  { desk: "crypto", source: "BeInCrypto", url: "https://beincrypto.com/feed/" },
  { desk: "crypto", source: "Bitcoinist", url: "https://bitcoinist.com/feed/" },
  { desk: "crypto", source: "NewsBTC", url: "https://www.newsbtc.com/feed/" },
  { desk: "crypto", source: "AMBCrypto", url: "https://ambcrypto.com/feed/" },
  { desk: "crypto", source: "The Defiant", url: "https://thedefiant.io/feed" },
  { desk: "crypto", source: "Blockworks", url: "https://blockworks.com/feed" },
  { desk: "crypto", source: "CoinJournal", url: "https://coinjournal.net/feed/" },
  { desk: "crypto", source: "DL News", url: "https://www.dlnews.com/rss/" },
  { desk: "crypto", source: "Bitcoin.com", url: "https://news.bitcoin.com/feed/" },
  {
    desk: "crypto",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=(Solana+OR+Jupiter+OR+BONK+OR+WIF+OR+Raydium+OR+Orca+OR+Render)+crypto+when:2d&hl=en-US&gl=US&ceid=US:en",
  },
  { desk: "finance", source: "Investing", url: "https://www.investing.com/rss/news.rss" },
  {
    desk: "finance",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=stocks+OR+earnings+OR+%22S%26P%22+OR+nasdaq+OR+%22wall+street%22+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  { desk: "finance", source: "CNBC", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
  { desk: "finance", source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml" },
  { desk: "finance", source: "FT", url: "https://www.ft.com/markets?format=rss" },
  { desk: "finance", source: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
  { desk: "finance", source: "Yahoo Finance", url: "https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGSPC&region=US&lang=en-US" },
  {
    desk: "finance",
    source: "WSJ",
    url: "https://news.google.com/rss/search?q=site:wsj.com+markets+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "finance",
    source: "Bloomberg",
    url: "https://news.google.com/rss/search?q=site:bloomberg.com+(crypto+OR+markets)+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "ai",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=OpenAI+OR+Anthropic+OR+xAI+OR+%22artificial+intelligence%22+OR+NVIDIA+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  { desk: "ai", source: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { desk: "ai", source: "The Verge", url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
  { desk: "ai", source: "MIT Tech", url: "https://www.technologyreview.com/feed/" },
  { desk: "ai", source: "Ars Technica", url: "https://arstechnica.com/ai/feed/" },
  { desk: "ai", source: "Wired", url: "https://www.wired.com/feed/tag/ai/latest/rss" },
  { desk: "ai", source: "NYT", url: "https://rss.nytimes.com/services/xml/rss/nyt/Technology.xml" },
  { desk: "ai", source: "BBC", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
  { desk: "ai", source: "Google", url: "https://blog.google/innovation-and-ai/technology/ai/rss/" },
  { desk: "commodities", source: "OilPrice", url: "https://oilprice.com/rss/main" },
  { desk: "commodities", source: "FT", url: "https://www.ft.com/commodities?format=rss" },
  { desk: "commodities", source: "CNBC", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
  { desk: "commodities", source: "BBC", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  {
    desk: "commodities",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=gold+OR+silver+OR+%22crude+oil%22+OR+copper+OR+commodities+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "names",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=(Apple+OR+Nvidia+OR+Tesla+OR+Micron+OR+SpaceX+OR+Anthropic)+when:2d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "names",
    source: "Wire",
    url: "https://news.google.com/rss/search?q=SpaceX+OR+OpenAI+OR+Anthropic+OR+Anduril+OR+Neuralink+OR+Stripe+OR+xAI+OR+%22pre-IPO%22+when:7d&hl=en-US&gl=US&ceid=US:en",
  },
  { desk: "names", source: "TechCrunch", url: "https://techcrunch.com/feed/" },
  { desk: "names", source: "CNBC", url: "https://www.cnbc.com/id/19854910/device/rss/rss.html" },
  {
    desk: "macro",
    source: "Trading Economics",
    url: "https://news.google.com/rss/search?q=site:tradingeconomics.com+when:3d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "macro",
    source: "Investing",
    url: "https://news.google.com/rss/search?q=site:investing.com+(gold+OR+oil+OR+fed+OR+nasdaq)+when:2d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "macro",
    source: "MarketWatch",
    url: "https://news.google.com/rss/search?q=site:marketwatch.com+(stocks+OR+commodities+OR+fed)+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
  {
    desk: "macro",
    source: "Reuters",
    url: "https://news.google.com/rss/search?q=site:reuters.com+(markets+OR+commodities+OR+currencies)+when:1d&hl=en-US&gl=US&ceid=US:en",
  },
];

const AMP = "&" + "amp;";
const LT = "&" + "lt;";
const GT = "&" + "gt;";
const QUOT = "&" + "quot;";
const APOS = "&" + "apos;";
const APOS39 = "&" + "#39;";

function decodeCopy(raw: string) {
  const text = raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .split(AMP).join("&")
    .split(LT).join("<")
    .split(GT).join(">")
    .split(QUOT).join('"')
    .split(APOS).join("'")
    .split(APOS39).join("'")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "");
  return text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decode(raw: string) {
  const text = raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .split(AMP).join("&")
    .split(LT).join("<")
    .split(GT).join(">")
    .split(QUOT).join('"')
    .split(APOS).join("'")
    .split(APOS39).join("'")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&nbsp;/gi, " ");
  return text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function imageOf(block: string): string {
  const raw =
    block.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ||
    block.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] ||
    block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image/i)?.[1] ||
    block.match(/<enclosure[^>]+type=["']image[^"']*["'][^>]*url=["']([^"']+)["']/i)?.[1] ||
    block.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1] ||
    block.match(/https?:[^"'<\s>]+\.(?:jpg|jpeg|png|webp)/i)?.[0] ||
    "";
  const url = decode(raw);
  if (!url.startsWith("http")) return "";
  if (/1x1|pixel|spacer|tracking|logo|banner|wordmark|sprite|badge|favicon/i.test(url)) return "";
  return url;
}

function echo(title: string, text: string, source: string) {
  const a = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const b = text.toLowerCase().replace(/[^a-z0-9]/g, "");
  const extra = source.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!b || b === a) return true;
  return b.startsWith(a) && b.length <= a.length + extra.length + 12;
}

function titles(xml: string, desk: NewsDesk, source: string): Headline[] {
  const out: Headline[] = [];
  for (const block of xml.split(/<(?:item|entry)[\s>]/i).slice(1, 13)) {
    const title = decode(block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "");
    const url = decode(
      block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ||
        block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ||
        block.match(/<guid[^>]*>(https?:[\s\S]*?)<\/guid>/i)?.[1] ||
        "",
    );
    const stamp = decode(block.match(/<(?:pubDate|updated|published)[^>]*>([\s\S]*?)<\/(?:pubDate|updated|published)>/i)?.[1] || "");
    const encoded = decodeCopy(block.match(/<content:encoded[^>]*>([\s\S]*?)<\/content:encoded>/i)?.[1] || "");
    const atom = decodeCopy(block.match(/<content(?:\s[^>]*)?>([\s\S]*?)<\/content>/i)?.[1] || "");
    const described = decodeCopy(block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || block.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] || "");
    const named = title.includes(" - ") ? title.split(" - ").slice(-1)[0]?.trim() : "";
    const cleanTitle = title.replace(/ - [^-]+$/, "") || title;
    const display = (named && source === "Wire" ? named : source).replace(/^www\./i, "");
    const fullest = [encoded, atom, described].sort((a, b) => b.length - a.length)[0] || "";
    let copy = fullest.slice(0, 12000);
    if (echo(cleanTitle, copy, display) || challenge(copy)) copy = "";
    const blurb = copy && echo(cleanTitle, copy.slice(0, 180), display) ? "" : copy.slice(0, 180);
    const image = imageOf(block);
    const at = stamp ? Date.parse(stamp) || 0 : 0;
    if (cleanTitle) out.push({ title: cleanTitle, source: display, url, desk, at, blurb, image, copy });
  }
  return out;
}

function httpsImage(raw: string): string {
  const url = decode(raw).trim();
  if (!url.startsWith("https://")) return "";
  if (/pixel|spacer|1x1|logo|banner|wordmark|favicon/i.test(url)) return "";
  return url;
}

function ogImage(html: string): string {
  const patterns = [
    /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i,
  ];
  for (const pattern of patterns) {
    const hit = html.match(pattern)?.[1];
    if (!hit) continue;
    const url = httpsImage(hit);
    if (url) return url;
  }
  return "";
}

/** Akamai and Cloudflare challenge pages are not the piece. */
function challenge(text: string): boolean {
  return /edgesuite|access denied|just a moment/i.test(text);
}

async function readCap(res: Response, limit: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return new TextDecoder("utf-8", { fatal: false }).decode(buf.subarray(0, limit));
  }
  const parts: Uint8Array[] = [];
  let got = 0;
  try {
    while (got < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.byteLength, limit - got);
      const slice = new Uint8Array(take);
      slice.set(value.subarray(0, take));
      parts.push(slice);
      got += take;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const merged = new Uint8Array(got);
  let at = 0;
  for (const part of parts) {
    merged.set(part, at);
    at += part.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

/** Direct publisher pages with no RSS image. At most 8, then the 60s cache holds the result. */
async function paint(rows: Headline[]): Promise<void> {
  const targets = rows.filter((row) => !row.image && row.url.startsWith("https://") && !row.url.includes("news.google.com")).slice(0, 8);
  await Promise.all(
    targets.map(async (row) => {
      try {
        const res = await fetch(row.url, {
          headers: {
            accept: "text/html,application/xhtml+xml",
            "user-agent": "Mozilla/5.0 (compatible; SendaDesk/1.0; +https://senda.pocketnova.app)",
          },
          redirect: "follow",
          signal: AbortSignal.timeout(5000),
        });
        const page = await readCap(res, 80_000);
        if (challenge(page)) {
          if (challenge(row.copy)) row.copy = "";
          if (challenge(row.blurb)) row.blurb = "";
          return;
        }
        const image = ogImage(page);
        if (image) row.image = image;
      } catch {
        /* the row keeps the feed's empty image */
      }
    }),
  );
}

/** Round-robin. A pictured outlet can place three. Google News, which has no picture, places four in the whole list. */
function mix(lanes: Headline[][]): Headline[] {
  const rows: Headline[] = [];
  const counts = new Map<string, number>();
  const key = (row: Headline) => (row.url.includes("news.google.com") ? "google" : row.source);
  const take = (limit: number) => {
    let guard = 0;
    while (rows.length < limit && lanes.some((lane) => lane.length) && guard++ < 800) {
      let added = false;
      for (const lane of lanes) {
        if (rows.length >= limit || !lane.length) continue;
        const k = key(lane[0]);
        const cap = k === "google" ? 4 : 3;
        if ((counts.get(k) || 0) >= cap) continue;
        const row = lane.shift();
        if (!row) continue;
        rows.push(row);
        counts.set(k, (counts.get(k) || 0) + 1);
        added = true;
      }
      if (!added) break;
    }
  };
  take(48);
  return rows;
}

let cached: { at: number; rows: Headline[] } | null = null;

/** Newest first. A frozen feed does not sit on top of today's wire. At most three from one outlet. */
function rank(rows: Headline[]): Headline[] {
  const now = Date.now();
  const fresh = rows.filter((row) => row.url.startsWith("https://") && row.at > 0 && row.at <= now + 3_600_000 && now - row.at <= 3 * 86_400_000);
  const sorted = [...fresh].sort((a, b) => b.at - a.at);
  const counts = new Map<string, number>();
  const out: Headline[] = [];
  for (const row of sorted) {
    const n = counts.get(row.source) || 0;
    if (n >= 3) continue;
    counts.set(row.source, n + 1);
    out.push(row);
    if (out.length >= 36) break;
  }
  return out;
}

export async function pullHeadlines(): Promise<Headline[]> {
  if (cached && Date.now() - cached.at < 60_000) return cached.rows;
  const batches = await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        const r = await fetch(feed.url, {
          headers: {
            accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
            "user-agent": "Mozilla/5.0 (compatible; SendaDesk/1.0; +https://senda.pocketnova.app)",
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!r.ok) return [];
        return titles(await r.text(), feed.desk, feed.source);
      } catch {
        return [];
      }
    }),
  );
  const seen = new Set<string>();
  const flat: Headline[] = [];
  for (const batch of batches) {
    for (const row of batch) {
      const key = row.title.toLowerCase();
      if (seen.has(key) || !row.url.startsWith("https://")) continue;
      seen.add(key);
      flat.push(row);
    }
  }
  const rows = rank(flat);
  if (!rows.length) return cached?.rows ?? [];
  cached = { at: Date.now(), rows };
  void paint(rows);
  return rows;
}

const WIRE_FILE = "news-wire.json";

export const loadHeadlines = createServerFn({ method: "GET" }).handler(async () => {
  const saved = await readHost(WIRE_FILE).catch(() => null);
  let held: Headline[] = [];
  let heldAt = 0;
  if (saved) {
    try {
      const parsed = JSON.parse(saved) as { at?: number; rows?: Headline[] };
      if (Array.isArray(parsed.rows)) {
        held = parsed.rows;
        heldAt = parsed.at || 0;
      }
    } catch {
      held = [];
    }
  }
  if (held.length && Date.now() - heldAt < 120_000) return held;
  try {
    const { pullWire } = await import("@/lib/wire-run");
    const rows = await pullWire(FEEDS);
    if (rows.length) {
      cached = { at: Date.now(), rows };
      await writeHost(WIRE_FILE, JSON.stringify({ at: Date.now(), rows })).catch(() => undefined);
      return rows;
    }
  } catch {
    /* the saved wire, then the TypeScript pull */
  }
  if (held.length) return held;
  return pullHeadlines();
});

