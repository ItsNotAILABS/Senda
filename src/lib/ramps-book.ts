/** A MoneyGram pickup order. A webhook can name an id. Only a status read can show a reference. */

export const RAMPS_STATUSES = [
  "pending_commit",
  "awaiting_funds",
  "funds_received",
  "completed",
  "paid_out",
  "refund_requested",
  "refund_mgi_pending",
  "refund_mgi_success",
  "refunded",
  "refund_failed",
  "quote_expired",
  "failed",
] as const;

export type RampsOrder = {
  id: string;
  wallet: string;
  amount: number | null;
  status: string;
  reference: string;
  at: number;
};

export function emptyOrders(): RampsOrder[] {
  return [];
}

/** The widget said an order exists. That is not a pickup code. */
export function remember(rows: RampsOrder[], input: { id: string; wallet: string; amount?: number | null; status?: string; at?: number }): RampsOrder[] {
  const id = input.id.trim();
  const wallet = input.wallet.trim();
  if (!id || !wallet) throw new Error("An order needs an id and a wallet.");
  const prior = rows.find((row) => row.id === id);
  const next: RampsOrder = {
    id,
    wallet,
    amount: typeof input.amount === "number" && input.amount > 0 ? input.amount : prior?.amount ?? null,
    status: input.status || prior?.status || "pending_commit",
    reference: prior?.reference || "",
    at: prior?.at || input.at || Date.now(),
  };
  return [next, ...rows.filter((row) => row.id !== id)].slice(0, 100);
}

/** A status read. The reference is live at completed, and stays for paid_out. Earlier statuses show none. */
export function applyStatus(row: RampsOrder, input: { status?: string; referenceNumber?: string }): RampsOrder {
  const status = input.status || row.status;
  const live = status === "completed" || status === "paid_out";
  return {
    ...row,
    status,
    reference: live ? input.referenceNumber || row.reference : "",
  };
}

export function hintId(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const row = body as Record<string, unknown>;
  const nested = row.transaction && typeof row.transaction === "object" ? (row.transaction as Record<string, unknown>) : null;
  const id = row.rampsTransactionId || row.id || nested?.id || "";
  return typeof id === "string" ? id.trim() : "";
}
