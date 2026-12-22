/** The bearer claim. Read the chain, then the code signs, then one witness. */

import { bearBag, bearerSol, claimCover, releaseBear } from "@/lib/bear";
import { openBearer, type Bearer } from "@/lib/bear-link";
import { claimDest, witnessOf, type Witness } from "@/lib/bear-plan";
import { chainRpc } from "@/lib/phantom";
import jsQR from "jsqr";

export type { Witness };
export type Settled = { signature: string; to: string; at: number };

export type BearRead = {
  bearer: Bearer;
  usd: number;
  sol: number;
  holds: string;
  coverOk: boolean;
  cover: string;
  settled: Settled | null;
  unread: boolean;
};

export function claimRecords(): ClaimRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const rows = JSON.parse(localStorage.getItem(LOG) || "[]") as ClaimRecord[];
    return Array.isArray(rows) ? rows.filter((row) => row && row.signature) : [];
  } catch {
    return [];
  }
}

/** A screenshot of the card. The white square is the claim. */
export async function readShot(file: File): Promise<string> {
  const bmp = await createImageBitmap(file);
  const widths = [bmp.width, 1400, 900, 600].filter((n, i, all) => n > 40 && n <= bmp.width && all.indexOf(n) === i);
  for (const width of widths) {
    const scale = width / bmp.width;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) continue;
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hit = jsQR(frame.data, frame.width, frame.height, { inversionAttempts: "attemptBoth" });
    if (hit?.data) return hit.data;
  }
  throw new Error("No claim in that image. Drop the Senda card, or paste the link.");
}

const LOG = "senda.bear.claims";

export type ClaimRecord = {
  at: number;
  signature: string;
  address: string;
  to: string;
  holds: string;
  usd: number;
  confirmed: boolean;
};

function within<T>(work: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

export async function readClaim(text: string): Promise<BearRead> {
  const bearer = openBearer(text);
  if (!bearer) throw new Error("That is not a bearer. Paste the link, the code, or the claim line on the image.");
  const bag = await within(bearBag(bearer.address), 4000);
  if (!bag) {
    return {
      bearer,
      usd: 0,
      sol: 0,
      holds: "",
      coverOk: false,
      cover: "The chain did not answer. This ticket stays on the sheet. Retry the read.",
      settled: null,
      unread: true,
    };
  }
  const [sol, cover] = await Promise.all([bearerSol(bearer.address), claimCover(bearer.address)]);
  const usd = bag.find((row) => row.symbol === "USDC")?.ui ?? 0;
  const holds = bag.length ? bag.map((row) => `${row.ui} ${row.symbol}`).join(" · ") : sol > 0 ? `${sol.toFixed(4)} SOL` : "";
  if (!bag.length) {
    const settled = await settledClaim(bearer.address);
    if (settled) {
      return { bearer, usd: 0, sol, holds: "", coverOk: false, cover: "This ticket has already been claimed.", settled, unread: false };
    }
  }
  return { bearer, usd, sol, holds, coverOk: cover.ok, cover: cover.line, settled: null, unread: false };
}

export async function settledClaim(address: string): Promise<Settled | null> {
  const sigs = await within(chainRpc("getSignaturesForAddress", [address, { limit: 6 }]), 2500);
  if (!Array.isArray(sigs)) return null;
  for (const row of sigs as Array<{ signature?: string; err?: unknown; blockTime?: number | null }>) {
    if (!row.signature || row.err) continue;
    const tx = await within(
      chainRpc("getTransaction", [row.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2, commitment: "confirmed" }]),
      2500,
    );
    if (!tx) continue;
    const to = claimDest(tx, address);
    if (!to) continue;
    return { signature: row.signature, to, at: row.blockTime ? row.blockTime * 1000 : Date.now() };
  }
  return null;
}

export async function settleWitness(signature: string): Promise<Witness> {
  const status = await within(
    chainRpc("getSignatureStatuses", [[signature], { searchTransactionHistory: true }]) as Promise<{
      value?: Array<{ err?: unknown; confirmationStatus?: string } | null>;
    }>,
    2500,
  );
  return witnessOf(status?.value?.[0], status != null);
}

export async function confirmSignature(signature: string): Promise<"confirmed" | "rejected" | "pending"> {
  const witness = await settleWitness(signature);
  if (witness === "final") return "confirmed";
  if (witness === "failed") return "rejected";
  return "pending";
}

/** The code signs once. A slow status does not send it again. A loser sees the claim that already paid. */
export async function takeClaim(read: BearRead, to: string): Promise<{ signature: string; confirmed: boolean; witness: Witness; lost: boolean; to: string }> {
  if (read.settled) throw new Error("This ticket has already been claimed.");
  if (read.unread) throw new Error(read.cover);
  if (!read.holds) throw new Error("This code is empty. Nothing will move.");
  if (!read.coverOk) throw new Error(read.cover);
  let signature = "";
  try {
    signature = await releaseBear({ secret: read.bearer.secret, to, allowWallet: true });
  } catch (error) {
    const prior = await settledClaim(read.bearer.address);
    if (prior) return { signature: prior.signature, confirmed: true, witness: "final", lost: true, to: prior.to || to };
    throw error;
  }
  const witness = await settleWitness(signature);
  if (witness === "failed") {
    const prior = await settledClaim(read.bearer.address);
    if (prior && prior.signature !== signature) return { signature: prior.signature, confirmed: true, witness: "final", lost: true, to: prior.to || to };
    throw new Error("The chain rejected it. Nothing is in the wallet.");
  }
  const record: ClaimRecord = {
    at: Date.now(),
    signature,
    address: read.bearer.address,
    to,
    holds: read.holds,
    usd: read.usd,
    confirmed: witness === "final",
  };
  try {
    const prev = JSON.parse(localStorage.getItem(LOG) || "[]") as ClaimRecord[];
    localStorage.setItem(LOG, JSON.stringify([record, ...(Array.isArray(prev) ? prev : [])].slice(0, 20)));
  } catch {
    /* the signature is still on screen */
  }
  return { signature, confirmed: witness === "final", witness, lost: false, to };
}
