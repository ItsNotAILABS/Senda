/** Read a headline inside Senda. The publisher page is fetched once and not stored. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { readPublisher } from "@/lib/article-body";

export type ArticleBody = { title: string; paragraphs: string[]; image: string };

function clean(raw: string): string {
  return raw
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hintPieces(hint: string): string[] {
  const blocks = hint
    .split(/\n+/)
    .map(clean)
    .filter((line) => line.length > 24 && !/^https?:/i.test(line));
  if (blocks.length >= 2) return blocks.slice(0, 64);
  const sentences = clean(hint)
    .split(/(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 24 && !/^https?:/i.test(line));
  const rows: string[] = [];
  let buf = "";
  for (const sentence of sentences) {
    if (buf && buf.length + sentence.length > 480) {
      rows.push(buf);
      buf = sentence;
    } else buf = buf ? `${buf} ${sentence}` : sentence;
  }
  if (buf) rows.push(buf);
  return rows.slice(0, 64);
}

function weight(rows: string[]): number {
  return rows.reduce((sum, line) => sum + line.length, 0);
}

async function otherCopy(title: string, blocked: string): Promise<ArticleBody | null> {
  const name = title.trim();
  if (name.length < 12) return null;
  let blockedHost = "";
  try {
    blockedHost = new URL(blocked).host.replace(/^www\./, "");
  } catch {
    blockedHost = "";
  }
  const res = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(name.slice(0, 140))}&hl=en-US&gl=US&ceid=US:en`, {
    headers: { accept: "application/rss+xml", "user-agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return null;
  const xml = await res.text();
  const links: string[] = [];
  for (const block of xml.split(/<item[\s>]/i).slice(1, 6)) {
    const raw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] || block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || "";
    const link = raw.split("&").join("&").trim();
    if (!link.startsWith("https://")) continue;
    try {
      const host = new URL(link).host.replace(/^www\./, "");
      if (blockedHost && host.endsWith(blockedHost)) continue;
    } catch {
      continue;
    }
    links.push(link);
  }
  for (const link of links) {
    try {
      const body = await readPublisher(link);
      if (body.paragraphs.length) return { title: body.title || name, paragraphs: body.paragraphs, image: body.image };
    } catch {
      /* the next copy */
    }
  }
  return null;
}

export const readArticle = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ url: z.string().url().max(500), hint: z.string().max(12000).optional(), title: z.string().max(300).optional() }).parse(input))
  .handler(async ({ data }): Promise<ArticleBody> => {
    const url = new URL(data.url);
    if (url.protocol !== "https:") throw new Error("That page stays outside.");
    const kept = hintPieces(data.hint || "");
    const publisher = readPublisher(data.url).catch(() => null);
    const copy = otherCopy(data.title || "", data.url).catch(() => null);
    const [body, other] = await Promise.all([
      Promise.race([publisher, new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000))]),
      Promise.race([copy, new Promise<null>((resolve) => setTimeout(() => resolve(null), 4_000))]),
    ]);
    const pubOk = body && weight(body.paragraphs) >= 80 ? body : null;
    const copyOk = other && other.paragraphs.length ? other : null;
    if (pubOk && (!copyOk || weight(pubOk.paragraphs) >= weight(copyOk.paragraphs))) return pubOk;
    if (copyOk && weight(copyOk.paragraphs) >= weight(kept)) return copyOk;
    if (pubOk) return pubOk;
    if (weight(kept) >= 80) return { title: data.title || "", paragraphs: kept, image: copyOk?.image || "" };
    if (copyOk) return copyOk;
    throw new Error("The publisher did not send the piece.");
  });
