/** Go asks the chain. Python refuses a row the chain has not seen. */

import { hostRpc } from "@/lib/host-io";
import { goBin, pyJson, runHost } from "@/lib/host-engine";

export type Sight = "ok" | "err" | "miss";

export async function paySight(signature: string): Promise<Sight> {
  const via = await hostRpc("getSignatureStatuses", [[signature], { searchTransactionHistory: true }]);
  const value = (via?.result as { value?: Array<{ err?: unknown; confirmationStatus?: string } | null> } | null)?.value?.[0];
  if (value) {
    if (value.err) return "err";
    if (value.confirmationStatus === "processed" || value.confirmationStatus === "confirmed" || value.confirmationStatus === "finalized") return "ok";
  }
  const bin = await goBin("sendapay", "senda-pay");
  const raw = await runHost(bin, [], JSON.stringify({ signatures: [signature] }), undefined, 9000);
  const body = JSON.parse(raw) as { ok?: boolean; rows?: Array<{ signature?: string; sight?: Sight }> };
  const row = body.rows?.find((item) => item.signature === signature);
  if (!body.ok || !row?.sight) return "miss";
  return row.sight;
}

export async function payAdmit(row: { signature: string; side: string; usd: number; sight: Sight }): Promise<void> {
  const body = (await pyJson("senda_pay", JSON.stringify(row))) as { ok?: boolean; error?: string };
  if (!body.ok) throw new Error(body.error || "The payment book refused that row.");
}
