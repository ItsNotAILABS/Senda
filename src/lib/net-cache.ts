/** One reply shared by every open desk, so public nodes are not asked once per browser. */

import { hostJson } from "@/lib/host-io";

type Hit = { at: number; status: number; body: unknown };

const mem = new Map<string, Hit>();
const flight = new Map<string, Promise<{ ok: boolean; status: number; body: unknown }>>();

function headerMap(headers: RequestInit["headers"]): Record<string, string> | undefined {
  if (!headers) return undefined;
  if (headers instanceof Headers) {
    const out: Record<string, string> = {};
    headers.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(headers)) return Object.fromEntries(headers);
  return headers;
}

async function phoneHost(url: string, ttlMs: number): Promise<{ ok: boolean; status: number; body: unknown } | null> {
  try {
    const res = await fetch("/api/read", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url, ttl: ttlMs }),
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; status?: number; body?: unknown };
    if (typeof body.status !== "number") return null;
    return { ok: body.ok === true, status: body.status, body: body.body ?? null };
  } catch {
    return null;
  }
}

export async function cachedJson(
  url: string,
  ttlMs: number,
  init?: RequestInit,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  const key = `${init?.method || "GET"} ${url} ${typeof init?.body === "string" ? init.body : ""}`;
  const hit = mem.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return { ok: hit.status < 400, status: hit.status, body: hit.body };
  const running = flight.get(key);
  if (running) return hit && hit.status < 400 ? { ok: true, status: hit.status, body: hit.body } : running;
  const job = readJson(key, url, ttlMs, init, hit).finally(() => flight.delete(key));
  flight.set(key, job);
  if (hit && hit.status < 400) {
    void job;
    return { ok: true, status: hit.status, body: hit.body };
  }
  return job;
}

async function readJson(
  key: string,
  url: string,
  ttlMs: number,
  init: RequestInit | undefined,
  hit: Hit | undefined,
): Promise<{ ok: boolean; status: number; body: unknown }> {
  if ((init?.method || "GET") === "GET" && typeof window === "undefined") {
    const via = await hostJson(url, ttlMs, headerMap(init?.headers));
    if (via && (via.ok || via.status === 429)) {
      if (via.ok) mem.set(key, { at: Date.now(), status: via.status, body: via.body });
      else if (hit) return { ok: hit.status < 400, status: hit.status, body: hit.body };
      return via;
    }
  }
  if ((init?.method || "GET") === "GET" && typeof window !== "undefined") {
    const via = await phoneHost(url, ttlMs);
    if (via && (via.ok || via.status === 429)) {
      if (via.ok) mem.set(key, { at: Date.now(), status: via.status, body: via.body });
      else if (hit) return { ok: hit.status < 400, status: hit.status, body: hit.body };
      return via;
    }
  }
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
    const body = await r.json().catch(() => ({}));
    const limited = r.status === 429 || (body && typeof body === "object" && /rate limit|too many requests/i.test(JSON.stringify(body).slice(0, 240)));
    if (limited) {
      if (hit && hit.status < 400) return { ok: hit.status < 400, status: hit.status, body: hit.body };
      return { ok: false, status: 429, body };
    }
    if (r.ok) mem.set(key, { at: Date.now(), status: r.status, body });
    return { ok: r.ok, status: r.status, body };
  } catch (e) {
    if (hit) return { ok: hit.status < 400, status: hit.status, body: hit.body };
    throw e;
  }
}
