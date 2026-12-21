/** A Jupiter Trigger limit order. Jupiter builds it. The wallet signs it. It is not a market swap. A USDC payout asks Jupiter for 0.05% on the fill. If Jupiter refuses that fee account, the order is built again without it and the skip is logged. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { noteSkippedFee, orderFeeAttach } from "@/lib/desk-fee";
import { orderOnStack } from "@/lib/stack-rule.server";

const CREATE = "https://lite-api.jup.ag/trigger/v1/createOrder";
const EXECUTE = "https://lite-api.jup.ag/trigger/v1/execute";

function limitBody(
  input: { maker: string; inputMint: string; outputMint: string; makingAmount: string; takingAmount: string; expiredAt?: number },
  withFee: boolean,
  feeBps: string,
) {
  const fee = withFee ? orderFeeAttach(input.outputMint) : {};
  if (fee.feeBps) fee.feeBps = feeBps;
  const params: { makingAmount: string; takingAmount: string; feeBps?: string; expiredAt?: string } = {
    makingAmount: input.makingAmount,
    takingAmount: input.takingAmount,
  };
  if (fee.feeBps) params.feeBps = fee.feeBps;
  if (input.expiredAt && input.expiredAt > Math.floor(Date.now() / 1000)) params.expiredAt = String(Math.floor(input.expiredAt));
  return {
    maker: input.maker,
    payer: input.maker,
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    params,
    computeUnitPrice: "auto" as const,
    ...(fee.feeAccount ? { feeAccount: fee.feeAccount } : {}),
  };
}

export const jupLimitCreate = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({
      maker: z.string().min(32).max(48),
      inputMint: z.string().min(32).max(48),
      outputMint: z.string().min(32).max(48),
      makingAmount: z.string().regex(/^\d+$/),
      takingAmount: z.string().regex(/^\d+$/),
      expiredAt: z.number().int().optional(),
    }).parse(input),
  )
  .handler(async ({ data }) => {
    const ruled = await orderOnStack("limit");
    if (!ruled.ok || ruled.live !== true) return { ok: false as const, reason: ruled.error || "Limit is not a live rail." };
    const feeBps = String(ruled.feeBps ?? 0);
    const res = await fetch(CREATE, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(limitBody(data, true, feeBps)),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json()) as { requestId?: string; transaction?: string; error?: string; code?: number };
    if (res.ok && json.transaction && json.requestId) {
      return { ok: true as const, requestId: json.requestId, transaction: json.transaction };
    }
    const reason = json.error || `Jupiter limit ${res.status}`;
    if (orderFeeAttach(data.outputMint).feeAccount) {
      noteSkippedFee(reason);
      const again = await fetch(CREATE, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify(limitBody(data, false, feeBps)),
        signal: AbortSignal.timeout(8000),
      });
      const plain = (await again.json()) as { requestId?: string; transaction?: string; error?: string };
      if (again.ok && plain.transaction && plain.requestId) {
        return { ok: true as const, requestId: plain.requestId, transaction: plain.transaction };
      }
      return { ok: false as const, reason: plain.error || `Jupiter limit ${again.status}` };
    }
    return { ok: false as const, reason };
  });

export const jupLimitExecute = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ requestId: z.string().min(8), signedTransaction: z.string().min(20) }).parse(input))
  .handler(async ({ data }) => {
    const res = await fetch(EXECUTE, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(12000),
    });
    const json = (await res.json()) as { signature?: string; status?: string; error?: string };
    if (!res.ok || !json.signature) return { ok: false as const, reason: json.error || `Jupiter limit execute ${res.status}` };
    return { ok: true as const, signature: json.signature, status: json.status || "sent" };
  });

export type RestingOrder = {
  order: string;
  inputMint: string;
  outputMint: string;
  makingAmount: string;
  takingAmount: string;
};

/** Jupiter builds the trigger order. The connected wallet signs it. It rests. */
export async function placeLimit(input: {
  maker: string;
  inputMint: string;
  outputMint: string;
  makingAmount: string;
  takingAmount: string;
  expiredAt?: number;
}): Promise<{ signature: string; order: string }> {
  const { Buffer } = await import("buffer");
  const { VersionedTransaction } = await import("@solana/web3.js");
  const { requirePhantom, broadcastSigned } = await import("@/lib/phantom");
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  if (input.inputMint === USDC) {
    const { takeCut } = await import("@/lib/fee-take");
    const { chargedBps, ORDER_FEE_BPS } = await import("@/lib/desk-fee");
    await takeCut({ owner: input.maker, usd: Number(input.makingAmount) / 1_000_000, bps: chargedBps(ORDER_FEE_BPS, input.maker), lane: "order" });
  }
  const res = await fetch(CREATE, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(limitBody(input, true)),
  });
  let body = (await res.json()) as { transaction?: string; order?: string; error?: string; message?: string };
  if ((!res.ok || !body.transaction) && orderFeeAttach(input.outputMint).feeAccount) {
    throw new Error(body.error || body.message || "Jupiter did not take the 0.05% on this sell. The order was not opened.");
  } else if (!res.ok || !body.transaction) {
    throw new Error(body.error || body.message || `Jupiter did not build the limit order (${res.status}).`);
  }
  if (!body.transaction) throw new Error("Jupiter did not build the limit order.");
  const tx = VersionedTransaction.deserialize(Buffer.from(body.transaction, "base64"));
  const provider = await requirePhantom();
  const signed = await provider.signTransaction(tx);
  const signature = await broadcastSigned(signed);
  return { signature, order: body.order || signature };
}

const LIST = "https://lite-api.jup.ag/trigger/v1/getTriggerOrders";

export async function restingOrders(maker: string): Promise<RestingOrder[]> {
  const res = await fetch(`${LIST}?user=${maker}&orderStatus=active`, { headers: { accept: "application/json" } });
  if (!res.ok) return [];
  const body = (await res.json()) as { orders?: RestingOrder[] } | RestingOrder[];
  const rows = Array.isArray(body) ? body : body.orders || [];
  return rows.filter((row) => row && row.order);
}
