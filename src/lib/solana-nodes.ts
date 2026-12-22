/** Public Solana nodes. The last one that answered is tried first. A node that failed is skipped for a short while. */

import { hostRpc } from "@/lib/host-io";

export const SOLANA_NODES = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com",
  "https://rpc.ankr.com/solana",
  "https://solana.api.onfinality.io/public",
];

let sticky = "";
const down = new Map<string, number>();
const lag = new Map<string, number>();

export function nodeHost(): string {
  return sticky || "not asked yet";
}

export async function askNode(method: string, params: unknown[]): Promise<{ result: unknown; via: string }> {
  if (typeof window === "undefined") {
    const via = await hostRpc(method, params);
    if (via) {
      sticky = via.via || sticky;
      return via;
    }
  } else if (method !== "sendTransaction") {
    try {
      const r = await fetch("/api/rpc", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(8000),
      });
      const j = (await r.json()) as { result?: unknown; error?: { message?: string } };
      if (r.ok && !j.error && j && "result" in j) {
        sticky = "desk";
        return { result: j.result ?? null, via: "desk" };
      }
    } catch {
      /* the host is down; the public nodes below still answer */
    }
  }
  const now = Date.now();
  const live = SOLANA_NODES.filter((url) => (down.get(url) || 0) <= now);
  const order = (live.length ? live : SOLANA_NODES).slice().sort((a, b) => {
    const aLag = lag.get(a) ?? 9_000;
    const bLag = lag.get(b) ?? 9_000;
    if (aLag !== bLag) return aLag - bLag;
    if (sticky && a.includes(sticky)) return -1;
    if (sticky && b.includes(sticky)) return 1;
    return 0;
  });
  let last = "The chain did not answer.";
  for (const url of order) {
    const started = Date.now();
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(5000),
      });
      const j = (await r.json()) as { result?: unknown; error?: { message?: string } };
      if (j.error) {
        last = j.error.message || last;
        down.set(url, now + 15000);
        continue;
      }
      sticky = new URL(url).host;
      lag.set(url, Date.now() - started);
      down.delete(url);
      return { result: j.result ?? null, via: sticky };
    } catch (e) {
      last = e instanceof Error ? e.message : last;
      down.set(url, now + 20000);
    }
  }
  throw new Error(last);
}
