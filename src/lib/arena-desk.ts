/** Calls Paper Arena. The key is the caller's bearer. This desk does not store it. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { arenaPath, mediaRefusal, sha256Hex, swapBody } from "./arena-rules.ts";

const HOST = "paper-arena.senda-ai.trade";

function bearer(raw: string): string {
  const clean = raw.replace(/[\r\n]/g, "").trim().slice(0, 400);
  if (clean.length < 8) return "";
  return clean.toLowerCase().startsWith("bearer ") ? clean : `Bearer ${clean}`;
}

function publicHttps(raw: string): URL | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return null;
    const host = url.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local") || /^(127\.|10\.|192\.168\.|0\.|169\.254\.)/.test(host)) return null;
    return url;
  } catch {
    return null;
  }
}

async function pullFile(raw: string): Promise<{ mime: string; bytes: Uint8Array } | { error: string }> {
  const url = publicHttps(raw);
  if (!url) return { error: "The picture or video has to be a public https link." };
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12_000) });
  if (res.status >= 300 && res.status < 400) return { error: "That link redirected. Paste the file itself." };
  if (!res.ok) return { error: `${url.hostname} answered ${res.status}.` };
  const mime = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const bytes = new Uint8Array(await res.arrayBuffer());
  return { mime, bytes };
}

async function send(path: string, auth: string, init: RequestInit): Promise<{ status: number; text: string }> {
  const headers = new Headers(init.headers);
  headers.set("authorization", auth);
  headers.set("accept", "application/json");
  headers.set("user-agent", "SendaDesk/1.0");
  const res = await fetch(arenaPath(path), { ...init, headers, signal: AbortSignal.timeout(20_000) });
  const text = (await res.text()).slice(0, 8000);
  return { status: res.status, text };
}

export const arenaCall = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        op: z.enum(["markets", "account", "wallet", "profile", "avatar", "media", "link", "swap"]),
        authorization: z.string().max(400).optional(),
        body: z.string().max(8000).optional(),
        fileUrl: z.string().max(500).optional(),
        from: z.string().max(16).optional(),
        to: z.string().max(16).optional(),
        amount: z.number().positive().max(1_000_000_000).optional(),
        note: z.string().max(280).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<{ ok: boolean; status: number; text: string; hash?: string }> => {
    const auth = bearer(data.authorization || "");
    if (!auth) return { ok: false, status: 0, text: "Paper Arena needs the api_key on this call. It is not stored here." };
    try {
      if (data.op === "markets" || data.op === "account" || data.op === "wallet") {
        const path = data.op === "markets" ? "/markets" : data.op === "account" ? "/account" : "/wallet";
        const read = await send(path, auth, { method: "GET" });
        return { ok: read.status < 300, status: read.status, text: read.text };
      }
      if (data.op === "profile" || data.op === "link") {
        const path = data.op === "profile" ? "/profile" : "/profile/media/link";
        const read = await send(path, auth, { method: "POST", headers: { "content-type": "application/json" }, body: data.body || "{}" });
        return { ok: read.status < 300, status: read.status, text: read.text };
      }
      if (data.op === "swap") {
        if (!data.from || !data.to || !(data.amount && data.amount > 0)) return { ok: false, status: 0, text: "A swap needs from, to, and an amount." };
        const id = crypto.randomUUID();
        const read = await send("/swap", auth, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: swapBody(data.from, data.to, data.amount, id, data.note),
        });
        return { ok: read.status < 300, status: read.status, text: read.text, hash: id };
      }
      const pulled = await pullFile(data.fileUrl || "");
      if ("error" in pulled) return { ok: false, status: 0, text: pulled.error };
      const avatar = data.op === "avatar";
      const refusal = mediaRefusal(pulled.mime, pulled.bytes.byteLength, avatar);
      if (refusal) return { ok: false, status: 0, text: refusal };
      const hash = sha256Hex(pulled.bytes);
      const read = await send(avatar ? "/profile/avatar" : "/profile/media", auth, {
        method: "POST",
        headers: { "content-type": pulled.mime },
        body: new Blob([pulled.bytes], { type: pulled.mime }),
      });
      return { ok: read.status < 300, status: read.status, text: read.text, hash };
    } catch (error) {
      return { ok: false, status: 0, text: error instanceof Error ? error.message : "Paper Arena did not answer." };
    }
  });
