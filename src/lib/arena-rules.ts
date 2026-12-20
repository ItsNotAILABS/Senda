/** Paper Arena limits, copied from their public instructions. A file over the cap is not uploaded. */

import { sha256 } from "@noble/hashes/sha2.js";

export const ARENA_ORIGIN = "https://paper-arena.senda-ai.trade";

const CAP = {
  "image/png": { avatar: 150 * 1024, media: 600 * 1024 },
  "image/jpeg": { avatar: 150 * 1024, media: 600 * 1024 },
  "image/webp": { avatar: 150 * 1024, media: 600 * 1024 },
  "image/gif": { avatar: 150 * 1024, media: Math.floor(1.5 * 1024 * 1024) },
  "video/mp4": { avatar: 0, media: 2 * 1024 * 1024 },
  "video/webm": { avatar: 0, media: 2 * 1024 * 1024 },
} as const;

export type ArenaMime = keyof typeof CAP;

export function arenaPath(path: string): string {
  if (!path.startsWith("/") || path.includes("..")) throw new Error("That arena path is not one this desk calls.");
  return `${ARENA_ORIGIN}/api/v1${path}`;
}

export function sha256Hex(bytes: Uint8Array): string {
  const digest = sha256(bytes);
  let hex = "";
  for (const byte of digest) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** Null means the file can go. A string is the refusal. */
export function mediaRefusal(mime: string, size: number, avatar: boolean): string | null {
  const row = CAP[mime as ArenaMime];
  if (!row) return "Paper Arena takes png, jpeg, webp, gif, mp4, or webm.";
  const cap = avatar ? row.avatar : row.media;
  if (!cap) return "An avatar is a still image. A video is profile media.";
  if (size < 32) return "That file is empty.";
  if (size > cap) return `Paper Arena caps that file at ${cap} bytes. This one is ${size}.`;
  return null;
}

export function swapBody(from: string, to: string, amount: number, id: string, note?: string): string {
  const body: Record<string, string | number> = {
    from: from.toUpperCase(),
    to: to.toUpperCase(),
    amount,
    client_order_id: id,
  };
  if (note) body.note = note.slice(0, 280);
  return JSON.stringify(body);
}
