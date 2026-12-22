/** A store memo. The price and the lines are the text Phantom signs. The payee is the signer, not a field in the text. */

export const STORE_KINDS = ["product", "software", "service", "item", "job", "license", "entity"] as const;
export type StoreKind = (typeof STORE_KINDS)[number];

export type StoreLine = { sku: string; kind: StoreKind; usd: number; title: string };
export type StoreRecord = { name: string; lines: StoreLine[] };

const KINDS = new Set<string>(STORE_KINDS);
const BAD = /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/;

export function storeMemo(store: StoreRecord): string {
  const name = clean(store.name, 40);
  if (!name) throw new Error("Name the store. Nothing was signed.");
  if (store.lines.length < 1 || store.lines.length > 8) throw new Error("A store has 1 to 8 lines. Nothing was signed.");
  const seen = new Set<string>();
  const lines = store.lines.map((line, index) => {
    const sku = line.sku.trim().toLowerCase() || `p${index + 1}`;
    if (!/^[a-z][a-z0-9-]{0,15}$/.test(sku) || seen.has(sku)) throw new Error("Each line needs its own short sku. Nothing was signed.");
    seen.add(sku);
    if (!KINDS.has(line.kind)) throw new Error("Pick what this thing is. Nothing was signed.");
    const usd = Math.round(line.usd * 100) / 100;
    if (!(usd >= 0.5) || usd > 5000) throw new Error("A line is $0.50 to $5,000. Nothing was signed.");
    const title = clean(line.title, 48);
    if (!title) throw new Error("Name the line. Nothing was signed.");
    return `${sku} ${line.kind} ${usd.toFixed(2)} ${title}`;
  });
  const text = ["SENDA STORE v1", name, ...lines].join("\n");
  if (text.length > 500) throw new Error("That store does not fit in one signature. Nothing was signed.");
  return text;
}

export function parseStore(text: string): StoreRecord | null {
  const body = textFromLogs(text);
  const rows = body.split("\n").map((row) => row.trim()).filter(Boolean);
  if (rows[0] !== "SENDA STORE v1") return null;
  if (rows.length < 3 || rows.length > 10) return null;
  const name = clean(rows[1], 40);
  if (!name || name !== rows[1]) return null;
  const seen = new Set<string>();
  const lines: StoreLine[] = [];
  for (const row of rows.slice(2)) {
    const parts = row.split(" ");
    if (parts.length < 4) return null;
    const [sku, kind, usdText] = parts;
    const title = parts.slice(3).join(" ");
    if (!/^[a-z][a-z0-9-]{0,15}$/.test(sku) || seen.has(sku)) return null;
    if (!KINDS.has(kind)) return null;
    if (!/^\d{1,4}\.\d{2}$/.test(usdText)) return null;
    const usd = Number(usdText);
    if (!(usd >= 0.5) || usd > 5000) return null;
    const named = clean(title, 48);
    if (!named || named !== title) return null;
    seen.add(sku);
    lines.push({ sku, kind: kind as StoreKind, usd, title: named });
  }
  if (lines.length < 1 || lines.length > 8) return null;
  return { name, lines };
}

export function textFromLogs(logs: string): string {
  const quoted = logs.match(/Memo \(len \d+\): "([\s\S]*?)"/);
  const raw = quoted ? quoted[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : logs;
  const at = raw.indexOf("SENDA STORE v1");
  return at >= 0 ? raw.slice(at) : "";
}

export function payMemo(signature: string, sku: string): string {
  return `STORE ${signature.slice(0, 8)} ${sku}`;
}

function clean(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > max || BAD.test(text)) return "";
  return text;
}

export async function readStore(signature: string): Promise<{ store: StoreRecord; payee: string }> {
  if (!/^(?:[1-9A-HJ-NP-Za-km-z]{80,90}|[0-9a-f]{64})$/.test(signature)) throw new Error("That is not a store signature.");
  const urls = ["https://api.mainnet-beta.solana.com", "https://solana-rpc.publicnode.com"];
  let last = "The store transaction was not found.";
  for (const url of urls) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getTransaction",
        params: [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }],
      }),
    });
    const body = (await res.json()) as { result?: { meta?: { err?: unknown; logMessages?: string[] }; transaction?: { message?: { accountKeys?: Array<string | { pubkey?: string }> } } }; error?: { message?: string } };
    if (body.error?.message) last = body.error.message;
    const tx = body.result;
    if (!tx || tx.meta?.err) continue;
    const store = parseStore(tx.meta?.logMessages?.join("\n") || "");
    const first = tx.transaction?.message?.accountKeys?.[0];
    const payee = typeof first === "string" ? first : first?.pubkey || "";
    if (!store || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(payee)) continue;
    return { store, payee };
  }
  throw new Error(last);
}
