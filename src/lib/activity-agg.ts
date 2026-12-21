/** Go reads two nodes. Python picks one face. A silent node does not become a confirmation. */

export type AggFace = "failed" | "finalized" | "confirmed" | "processing" | "unverified";

export async function liftStuck(signatures: string[]): Promise<Record<string, AggFace>> {
  if (!signatures.length) return {};
  const { goBin, pyJson, runHost } = await import("@/lib/host-engine");
  const bin = await goBin("sendaagg", "sendaagg");
  const raw = await runHost(bin, [], JSON.stringify({ signatures: signatures.slice(0, 12) }), undefined, 14000);
  const got = JSON.parse(raw) as { ok?: boolean; groups?: unknown };
  if (!got.ok) return {};
  const faced = (await pyJson("senda_agg", JSON.stringify({ op: "faces", groups: got.groups }))) as {
    ok?: boolean;
    rows?: { signature?: string; status?: AggFace }[];
  };
  if (!faced.ok || !Array.isArray(faced.rows)) return {};
  const out: Record<string, AggFace> = {};
  for (const row of faced.rows) {
    if (row.signature && row.status) out[row.signature] = row.status;
  }
  return out;
}
