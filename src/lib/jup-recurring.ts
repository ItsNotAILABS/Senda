/** A Jupiter time order. One signature opens it. Jupiter runs the slices. The create body has no partner-fee field, so this signature does not add the 0.05% book. A market fill of the same size does. */

import { jupAuthHeaders } from "@/lib/jup-key";

const CREATE = [
  "https://lite-api.jup.ag/recurring/v1/createOrder",
  "https://api.jup.ag/recurring/v1/createOrder",
];
const EXECUTE = [
  "https://lite-api.jup.ag/recurring/v1/execute",
  "https://api.jup.ag/recurring/v1/execute",
];

export async function placeTwap(input: {
  user: string;
  inputMint: string;
  outputMint: string;
  inAmount: string;
  numberOfOrders: number;
  interval: number;
}): Promise<{ signature: string }> {
  const { Buffer } = await import("buffer");
  const { VersionedTransaction } = await import("@solana/web3.js");
  const { requirePhantom, broadcastSigned } = await import("@/lib/phantom");
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  if (input.inputMint === USDC) {
    const { takeCut } = await import("@/lib/fee-take");
    const { chargedBps, ORDER_FEE_BPS } = await import("@/lib/desk-fee");
    await takeCut({ owner: input.user, usd: Number(input.inAmount) / 1_000_000, bps: chargedBps(ORDER_FEE_BPS, input.user), lane: "recurring" });
  }
  const orders = Math.max(2, Math.floor(input.numberOfOrders));
  const interval = Math.max(60, Math.floor(input.interval));
  let built: { transaction?: string; requestId?: string; error?: string } | null = null;
  let last = "Jupiter did not build the TWAP.";
  for (const url of CREATE) {
    const res = await fetch(url, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", ...jupAuthHeaders(url) },
      body: JSON.stringify({
        user: input.user,
        payer: input.user,
        inputMint: input.inputMint,
        outputMint: input.outputMint,
        params: { time: { inAmount: input.inAmount, numberOfOrders: orders, interval } },
      }),
    });
    const body = (await res.json()) as { transaction?: string; requestId?: string; error?: string; message?: string };
    if (res.ok && body.transaction && body.requestId) {
      built = body;
      break;
    }
    last = body.error || body.message || `Jupiter TWAP ${res.status}`;
  }
  if (!built?.transaction || !built.requestId) throw new Error(`${last} Nothing was signed again.`);
  const tx = VersionedTransaction.deserialize(Buffer.from(built.transaction, "base64"));
  const provider = await requirePhantom();
  const signed = await provider.signTransaction(tx);
  const raw = Buffer.from(signed.serialize()).toString("base64");
  for (const url of EXECUTE) {
    const res = await fetch(url, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", ...jupAuthHeaders(url) },
      body: JSON.stringify({ requestId: built.requestId, signedTransaction: raw }),
    });
    const body = (await res.json()) as { signature?: string; error?: string };
    if (res.ok && body.signature) return { signature: body.signature };
  }
  const signature = await broadcastSigned(signed);
  return { signature };
}
