/** Every public fetch and every chain read asks the Go host first. Python still decides. */

import { goBin } from "@/lib/host-engine";

const HOST = "http://127.0.0.1:8094";

let opening: Promise<boolean> | null = null;

async function health(): Promise<boolean> {
  try {
    const res = await fetch(`${HOST}/health`, { signal: AbortSignal.timeout(400) });
    return res.ok;
  } catch {
    return false;
  }
}

export function ensureHost(): Promise<boolean> {
  if (typeof window !== "undefined") return Promise.resolve(false);
  if (!opening) {
    opening = (async () => {
      if (await health()) return true;
      try {
        const bin = await goBin("host", "senda-host");
        const req = Function("return require")() as (id: string) => {
          spawn: (cmd: string, args: string[], opts: object) => { unref: () => void };
        };
        const child = req("node:child_process").spawn(bin, [], { detached: true, stdio: "ignore" });
        child.unref();
      } catch {
        opening = null;
        return false;
      }
      for (let i = 0; i < 40; i += 1) {
        if (await health()) return true;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      return false;
    })();
  }
  return opening;
}

export async function hostJson(
  url: string,
  ttlMs = 12_000,
  headers?: Record<string, string>,
): Promise<{ ok: boolean; status: number; body: unknown } | null> {
  if (!(await ensureHost())) return null;
  try {
    const res = await fetch(`${HOST}/json`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gets: [{ url, ttl: ttlMs, headers: headers || {} }] }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { rows?: Array<{ status?: number; body?: unknown }> };
    const row = body.rows?.[0];
    if (!row || typeof row.status !== "number") return null;
    return { ok: row.status >= 200 && row.status < 300, status: row.status, body: row.body ?? null };
  } catch {
    return null;
  }
}

export async function hostText(gets: Array<{ name: string; url: string }>): Promise<Array<{ name: string; status: number; body: string }> | null> {
  if (!(await ensureHost())) return null;
  try {
    const res = await fetch(`${HOST}/text`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ gets }),
      signal: AbortSignal.timeout(16_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { rows?: Array<{ name?: string; status?: number; body?: string }> };
    if (!Array.isArray(body.rows)) return null;
    return body.rows.map((row) => ({ name: String(row.name || ""), status: Number(row.status) || 0, body: String(row.body || "") }));
  } catch {
    return null;
  }
}

export async function hostRpc(method: string, params: unknown[]): Promise<{ result: unknown; via: string } | null> {
  if (!(await ensureHost())) return null;
  try {
    const res = await fetch(`${HOST}/rpc`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method, params }),
      signal: AbortSignal.timeout(9_000),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { ok?: boolean; result?: unknown; via?: string };
    if (!body.ok) return null;
    return { result: body.result ?? null, via: body.via || "host" };
  } catch {
    return null;
  }
}
