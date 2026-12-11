/** MoneyGram Ramps. The secret stays here. No key means no session and no reference. */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { applyStatus, emptyOrders, hintId, remember, type RampsOrder } from "@/lib/ramps-book";

const FILE = "data/ramps-orders.json";
const SANDBOX = "https://playground.xramps.moneygram.com";

function secret(): string {
  return process.env.MONEYGRAM_RAMPS_SECRET?.trim() || "";
}

export function rampsBase(): { url: string; sandbox: boolean } | { error: string } {
  const sk = secret();
  if (!sk) return { error: "MoneyGram Ramps is not configured. Sandbox keys start with ramps_sk_sbox_ after portal registration. This desk will not invent a reference." };
  const override = process.env.MONEYGRAM_RAMPS_BASE?.trim().replace(/\/$/, "") || "";
  if (override) return { url: override, sandbox: sk.includes("_sbox_") };
  if (sk.startsWith("ramps_sk_sbox_")) return { url: SANDBOX, sandbox: true };
  if (sk.startsWith("ramps_sk_prod_")) return { error: "A production key needs MONEYGRAM_RAMPS_BASE. MoneyGram does not publish that host." };
  return { error: "That is not a MoneyGram Ramps secret." };
}

async function load(): Promise<RampsOrder[]> {
  try {
    const raw = JSON.parse(await readFile(FILE, "utf8")) as RampsOrder[];
    return Array.isArray(raw) ? raw : emptyOrders();
  } catch {
    return emptyOrders();
  }
}

async function save(rows: RampsOrder[]): Promise<void> {
  await mkdir("data", { recursive: true });
  await writeFile(FILE, JSON.stringify(rows));
}

export async function rampsOrders(wallet = ""): Promise<{ configured: boolean; sandbox: boolean; orders: RampsOrder[]; error?: string }> {
  const base = rampsBase();
  const rows = await load();
  const orders = wallet ? rows.filter((row) => row.wallet === wallet) : rows;
  if ("error" in base) return { configured: false, sandbox: false, orders, error: base.error };
  return { configured: true, sandbox: base.sandbox, orders };
}

export async function rampsSession(walletAddress: string, mode: "off-ramp" | "on-ramp" = "off-ramp"): Promise<{ configured: true; sandbox: boolean; sessionToken: string; sessionId: string; widgetUrl: string; mode: "off-ramp" | "on-ramp" } | { configured: false; error: string }> {
  const base = rampsBase();
  if ("error" in base) return { configured: false, error: base.error };
  if (walletAddress.trim().length < 32) return { configured: false, error: "A Solana address is required." };
  const res = await fetch(`${base.url}/api/v1/sessions`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": secret() },
    body: JSON.stringify({ walletAddress: walletAddress.trim(), chain: "solana" }),
    signal: AbortSignal.timeout(15000),
  });
  const body = (await res.json().catch(() => ({}))) as { sessionToken?: string; sessionId?: string; widgetUrl?: string; message?: string; error?: string };
  if (!res.ok || !body.sessionToken || !body.widgetUrl) {
    return { configured: false, error: body.message || body.error || `MoneyGram ${res.status}` };
  }
  const widget = new URL(body.widgetUrl);
  widget.searchParams.set("mode", mode);
  return { configured: true, sandbox: base.sandbox, sessionToken: body.sessionToken, sessionId: body.sessionId || "", widgetUrl: widget.toString(), mode };
}

export async function rampsRemember(input: { id: string; wallet: string; amount?: number | null; status?: string }): Promise<RampsOrder> {
  const rows = remember(await load(), input);
  await save(rows);
  const saved = rows.find((row) => row.id === input.id);
  if (!saved) throw new Error("The order was not kept.");
  return saved;
}

export async function rampsRead(id: string): Promise<RampsOrder> {
  const base = rampsBase();
  if ("error" in base) throw new Error(base.error);
  const rows = await load();
  const row = rows.find((item) => item.id === id);
  if (!row) throw new Error("That pickup is not on this desk.");
  const res = await fetch(`${base.url}/api/v1/transactions/${encodeURIComponent(id)}/status?sync=true`, {
    headers: { "x-api-key": secret() },
    signal: AbortSignal.timeout(15000),
  });
  const body = (await res.json().catch(() => ({}))) as { status?: string; referenceNumber?: string; message?: string; error?: string };
  if (!res.ok || !body.status) throw new Error(body.message || body.error || `MoneyGram ${res.status}`);
  const next = applyStatus(row, body);
  await save(rows.map((item) => (item.id === id ? next : item)));
  return next;
}

/** The body is a hint. The reference comes from the status read, or it does not come. */
export async function rampsHook(body: unknown): Promise<{ acted: boolean; order?: RampsOrder; error?: string }> {
  const id = hintId(body);
  if (!id) return { acted: false };
  try {
    const order = await rampsRead(id);
    return { acted: true, order };
  } catch (error) {
    return { acted: false, error: error instanceof Error ? error.message : "The status read failed." };
  }
}
