/** Read a publisher page in this process. No Python, no second folder. */

export type ReadPiece = { title: string; paragraphs: string[]; image: string };

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const SKIP = /cookie|subscribe to|sign up|newsletter|privacy policy|all rights reserved|journalistic independence|advertisement|sponsored content|free api credits|claim credits/i;
const PROMO = /^(magazine:|also read|read more|related:|watch:|video:)/i;

async function once(url: string, nav: boolean): Promise<{ ok: boolean; page: string }> {
  const headers: Record<string, string> = {
    "user-agent": UA,
    accept: "text/html,application/xhtml+xml",
    "accept-language": "en-US,en;q=0.9",
  };
  if (nav) {
    headers.referer = "https://www.google.com/";
    headers["sec-fetch-dest"] = "document";
    headers["sec-fetch-mode"] = "navigate";
    headers["sec-fetch-site"] = "cross-site";
    headers["sec-fetch-user"] = "?1";
    headers["upgrade-insecure-requests"] = "1";
  }
  const res = await fetch(url, { headers, redirect: "follow", signal: AbortSignal.timeout(12_000) });
  return { ok: res.ok, page: await res.text() };
}

function usable(page: string, ok: boolean): boolean {
  if (blocked(page)) return false;
  if (!ok && !/<p\b/i.test(page) && !/articleBody/.test(page)) return false;
  return page.length > 0;
}

async function pull(url: string): Promise<string> {
  const first = await once(url, true);
  if (usable(first.page, first.ok)) return first.page.slice(0, 900_000);
  const second = await once(url, false);
  if (usable(second.page, second.ok)) return second.page.slice(0, 900_000);
  throw new Error("The publisher did not send the piece.");
}

function plain(raw: string): string {
  const text = raw
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&/g, "&")
    .replace(/"/g, '"')
    .replace(/&#39;|'/g, "'")
    .replace(/</g, "<")
    .replace(/>/g, ">");
  return text.replace(/\s+/g, " ").trim();
}

function meta(page: string, name: string): string {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]+content=["']([\\s\\S]*?)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([\\s\\S]*?)["'][^>]+(?:property|name)=["']${name}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const hit = page.match(pattern);
    if (hit?.[1]) return plain(hit[1]);
  }
  return "";
}

function keep(line: string): boolean {
  if (line.length < 28 || SKIP.test(line) || PROMO.test(line)) return false;
  if (/edgesuite|reference #|access denied|just a moment/i.test(line)) return false;
  if (/shutterstock|getty images|modified by blockworks/i.test(line)) return false;
  if (/^https?:/i.test(line)) return false;
  return true;
}

function pack(text: string): string[] {
  const parts = text.split(/\n+/).map(plain).filter(Boolean);
  if (parts.length === 1 && parts[0].length > 420) {
    const sentences = parts[0].split(/(?<=[.!?])\s+/);
    const rows: string[] = [];
    let buf = "";
    for (const sentence of sentences) {
      if (buf && buf.length + sentence.length > 480) {
        rows.push(buf.trim());
        buf = sentence;
      } else buf = buf ? `${buf} ${sentence}` : sentence;
    }
    if (buf) rows.push(buf.trim());
    return rows.filter(keep);
  }
  return parts.filter(keep);
}

function dedupe(rows: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of rows) {
    const key = row.slice(0, 180);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function longer(left: string[], right: string[]): string[] {
  const size = (rows: string[]) => rows.reduce((sum, row) => sum + row.length, 0);
  return size(right) > size(left) ? right : left;
}

function fromJsonld(page: string): string[] {
  const rows: string[] = [];
  for (const block of page.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try {
      data = JSON.parse(block[1]);
    } catch {
      continue;
    }
    const nodes = Array.isArray(data) ? data : [data];
    const extra: Record<string, unknown>[] = [];
    for (const node of nodes) {
      if (node && typeof node === "object" && Array.isArray((node as { "@graph"?: unknown })["@graph"])) {
        for (const item of (node as { "@graph": unknown[] })["@graph"]) {
          if (item && typeof item === "object") extra.push(item as Record<string, unknown>);
        }
      }
    }
    for (const node of [...nodes, ...extra]) {
      if (!node || typeof node !== "object") continue;
      const body = (node as { articleBody?: unknown }).articleBody;
      if (typeof body !== "string" || body.length < 80) continue;
      rows.push(...pack(body));
    }
  }
  return dedupe(rows);
}

function htmlParagraphs(page: string): string[] {
  const source = page.replace(/<(script|style|nav|footer|aside|noscript|header)\b[\s\S]*?<\/\1>/gi, " ");
  const rows: string[] = [];
  for (const hit of source.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
    const line = plain(hit[1]);
    if (line.length > 280) rows.push(...pack(line));
    else if (keep(line)) rows.push(line);
  }
  const size = rows.reduce((sum, row) => sum + row.length, 0);
  if (size < 700) {
    const art = source.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    if (art) {
      const text = plain(art[1].replace(/<[^>]+>/g, "\n"));
      return longer(rows, pack(text));
    }
  }
  return dedupe(rows);
}

function blocked(page: string): boolean {
  const head = page.slice(0, 5000).toLowerCase();
  if (head.includes("errors.edgesuite.net")) return true;
  if (head.includes("reference #") && head.includes("akamai")) return true;
  if (head.includes("just a moment") && head.includes("cloudflare")) return true;
  return false;
}

function paragraphs(page: string): string[] {
  if (blocked(page)) return [];
  let rows = longer(htmlParagraphs(page), fromJsonld(page));
  if (!rows.length) {
    const blurb = meta(page, "og:description") || meta(page, "description");
    if (blurb.length > 40 && !blurb.includes("<")) rows = [blurb];
  }
  const kept: string[] = [];
  let total = 0;
  for (const row of rows) {
    if (kept.length === 64 || total > 18_000) break;
    kept.push(row);
    total += row.length;
  }
  return kept;
}

async function unwrapGoogle(url: string): Promise<string> {
  if (!url.includes("news.google.com") || !url.includes("/articles/")) return url;
  const page = await pull(url);
  const art = page.match(/data-n-a-id="([^"]+)"/);
  const ts = page.match(/data-n-a-ts="(\d+)"/);
  const sg = page.match(/data-n-a-sg="([^"]+)"/);
  if (!art || !ts || !sg) return url;
  const inner = [
    "garturlreq",
    [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
    art[1],
    Number(ts[1]),
    sg[1],
  ];
  const payload = [[["Fbv4je", JSON.stringify(inner), null, "1"]]];
  const body = new URLSearchParams({ "f.req": JSON.stringify(payload) });
  const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute?rpcids=Fbv4je", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", "user-agent": UA },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const raw = await res.text();
  for (const hit of raw.match(/https?:\/\/[^\\"]+/g) || []) {
    if (!hit.includes("news.google.") && !hit.includes("googleusercontent")) return hit;
  }
  return url;
}

/** The piece on the publisher page. Throws when the page is a block or a headline only. */
export async function readPublisher(url: string): Promise<ReadPiece> {
  if (!url.startsWith("https://")) throw new Error("https only");
  const opened = await unwrapGoogle(url);
  if (opened.includes("news.google.")) throw new Error("The publisher link did not open.");
  const page = await pull(opened);
  let title = meta(page, "og:title");
  if (!title) {
    const hit = page.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    title = hit ? plain(hit[1]) : "";
  }
  let body = paragraphs(page);
  let image = meta(page, "og:image");
  if (!image.startsWith("http") || /logo|icon|sprite|pixel|1x1|badge|banner|wordmark|favicon/i.test(image)) image = "";
  const head = plain(title).toLowerCase();
  const peeled: string[] = [];
  for (const row of body) {
    let text = row;
    if (head.length > 12 && text.toLowerCase().startsWith(head)) text = text.slice(head.length).replace(/^[\s:—–\-|·]+/, "");
    if (text.length > 280) peeled.push(...pack(text).filter(keep));
    else if (keep(text)) peeled.push(text);
  }
  if (peeled.length) body = peeled;
  if (!body.length || body.reduce((sum, line) => sum + line.length, 0) < 280) {
    throw new Error("The publisher did not send the piece.");
  }
  return { title, paragraphs: body, image };
}
