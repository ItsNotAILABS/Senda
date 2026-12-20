/**
 * Episodic memory for one wallet.
 * The vector is the market state, not a text embedding. There is no embedding
 * model here. A hit under the MESIE coherence floor is not returned.
 * Another wallet on this phone does not read these rows.
 */

import { claimBlob, deskOwner, writeBlob } from "./desk-bind.ts";
import { CPL_FLOOR, cosineSimilarity } from "./mesie-route.ts";

const KEY = "senda.agent.memory.v1";

export type Memory = {
  at: string;
  symbol: string;
  side: "buy" | "sell";
  usd: number;
  premium: number;
  change24h: number;
  drawdown: number;
};

export type Hit = { memory: Memory; score: number };

function load(): Memory[] {
  if (!deskOwner()) return [];
  try {
    const raw = claimBlob(KEY);
    const p = JSON.parse(raw || "[]") as Memory[];
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function vec(m: Pick<Memory, "premium" | "change24h" | "drawdown" | "side">): number[] {
  const clip = (n: number) => Math.max(-1, Math.min(1, n));
  return [clip(m.premium), clip(m.change24h), Math.max(0, Math.min(1, m.drawdown)), m.side === "buy" ? 1 : -1];
}

export function recentMemories(): Memory[] {
  return load().slice(0, 8);
}

export function cosine(a: number[], b: number[]): number {
  return cosineSimilarity(a, b);
}

export function remember(row: Memory) {
  if (!deskOwner()) return;
  const next = [...load(), row].slice(-40);
  try {
    writeBlob(KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
}

export function recall(
  query: Pick<Memory, "premium" | "change24h" | "drawdown" | "side">,
  k = 3,
): Hit[] {
  const q = vec(query);
  return load()
    .map((memory) => ({ memory, score: cosine(q, vec(memory)) }))
    .filter((hit) => hit.score >= CPL_FLOOR)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
