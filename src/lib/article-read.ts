/** Read a headline inside Senda. The publisher page is fetched once and not stored. */

import { createServerFn } from "@tanstack/react-start";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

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

function pyRoot(): string | null {
  const roots = [join(process.cwd(), "py"), "/workspace/py"];
  return roots.find((dir) => existsSync(join(dir, "senda_read", "engine.py"))) ?? null;
}

function readWithPython(url: string): Promise<ArticleBody> {
  const root = pyRoot();
  if (!root) return Promise.reject(new Error("no reader"));
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-m", "senda_read.engine"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The piece took too long."));
    }, 12_000);
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(Buffer.concat(out).toString()) as { title?: string; paragraphs?: string[]; image?: string; error?: string };
        const paragraphs = (parsed.paragraphs || []).map(clean).filter((line) => line.length > 40 && !line.includes("<") && !/^https?:/i.test(line));
        const image = clean(parsed.image || "");
        if (!paragraphs.length) throw new Error("The publisher did not send the piece.");
        resolve({ title: clean(parsed.title || ""), paragraphs, image: image.startsWith("http") ? image : "" });
      } catch (error) {
        reject(error instanceof Error ? error : new Error("The piece did not come back."));
      }
    });
    child.stdin.end(JSON.stringify({ url }));
  });
}

function hintPieces(hint: string): string[] {
  const blocks = hint
    .split(/\n+/)
    .map(clean)
    .filter((line) => line.length > 40 && !/^https?:/i.test(line));
  if (blocks.length >= 2) return blocks.slice(0, 64);
  const sentences = clean(hint)
    .split(/(?<=[.!?])\s+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 40 && !/^https?:/i.test(line));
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

export const readArticle = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ url: z.string().url().max(500), hint: z.string().max(12000).optional() }).parse(input))
  .handler(async ({ data }): Promise<ArticleBody> => {
    const url = new URL(data.url);
    if (url.protocol !== "https:") throw new Error("That page stays outside.");
    const kept = hintPieces(data.hint || "");
    try {
      const body = await readWithPython(data.url);
      if (weight(body.paragraphs) >= weight(kept)) return body;
      return { title: body.title, paragraphs: kept, image: body.image };
    } catch {
      if (kept.length) return { title: "", paragraphs: kept, image: "" };
      throw new Error("The publisher did not send the piece.");
    }
  });
