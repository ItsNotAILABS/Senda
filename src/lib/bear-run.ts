/** The bearer claim. Read the chain, then the code signs, then the signature has to confirm. */

import { bearBag, bearerSol, claimCover, releaseBear } from "@/lib/bear";
import { openBearer, type Bearer } from "@/lib/bear-link";
import { chainRpc } from "@/lib/phantom";
import jsQR from "jsqr";

export type BearRead = {
  bearer: Bearer;
  usd: number;
  sol: number;
  holds: string;
  coverOk: boolean;
  cover: string;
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

export async function readClaim(text: string): Promise<BearRead> {
  const bearer = openBearer(text);
  if (!bearer) throw new Error("That is not a bearer. Paste the link, the code, or the claim line on the image.");
  const [bag, sol, cover] = await Promise.all([bearBag(bearer.address), bearerSol(bearer.address), claimCover(bearer.address)]);
  const usd = bag.find((row) => row.symbol === "USDC")?.ui ?? 0;
  const holds = bag.length ? bag.map((row) => `${row.ui} ${row.symbol}`).join(" · ") : sol > 0 ? `${sol.toFixed(4)} SOL` : "";
  return { bearer, usd, sol, holds, coverOk: cover.ok, cover: cover.line };
}

export async function confirmSignature(signature: string): Promise<"confirmed" | "rejected" | "pending"> {
  for (let i = 0; i < 12; i += 1) {
    const status = (await chainRpc("getSignatureStatuses", [[signature]]).catch(() => null)) as { value?: Array<{ err?: unknown; confirmationStatus?: string } | null> } | null;
    const row = status?.value?.[0];
    if (row?.err) return "rejected";
    if (row?.confirmationStatus === "confirmed" || row?.confirmationStatus === "finalized") return "confirmed";
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
  }
  return "pending";
}

/** The code signs. The connected wallet is the destination and is not charged. */
export async function takeClaim(read: BearRead, to: string): Promise<{ signature: string; confirmed: boolean }> {
  if (!read.holds) throw new Error("This code is empty. Nothing will move.");
  if (!read.coverOk) throw new Error(read.cover);
  const signature = await releaseBear({ secret: read.bearer.secret, to, allowWallet: true });
  const status = await confirmSignature(signature);
  if (status === "rejected") throw new Error("The chain rejected it. Nothing is in the wallet.");
  const record: ClaimRecord = {
    at: Date.now(),
    signature,
    address: read.bearer.address,
    to,
    holds: read.holds,
    usd: read.usd,
    confirmed: status === "confirmed",
  };
  try {
    const prev = JSON.parse(localStorage.getItem(LOG) || "[]") as ClaimRecord[];
    localStorage.setItem(LOG, JSON.stringify([record, ...(Array.isArray(prev) ? prev : [])].slice(0, 20)));
  } catch {
    /* the signature is still on screen */
  }
  return { signature, confirmed: status === "confirmed" };
}
