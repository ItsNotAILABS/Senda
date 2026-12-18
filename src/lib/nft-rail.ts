/** Magic Eden floors. Read only. A buy still signs on that marketplace. */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const BOOK = [
  { symbol: "mad_lads", name: "Mad Lads" },
  { symbol: "famous_fox_federation", name: "Famous Foxes" },
  { symbol: "okay_bears", name: "Okay Bears" },
  { symbol: "degods", name: "DeGods" },
  { symbol: "claynosaurz", name: "Claynosaurz" },
  { symbol: "tensorians", name: "Tensorians" },
  { symbol: "smb_gen2", name: "SMB Gen2" },
  { symbol: "froganas", name: "Froganas" },
] as const;

export type NftFloor = {
  symbol: string;
  name: string;
  floor: number;
  listed: number;
  week: number;
};

export type NftListing = {
  mint: string;
  price: number;
  seller: string;
  image: string;
};

const sol = (lamports: unknown) => {
  const n = Number(lamports) || 0;
  return n > 1_000 ? n / 1_000_000_000 : n;
};

export const loadNftFloors = createServerFn({ method: "GET" }).handler(async (): Promise<NftFloor[]> => {
  const rows = await Promise.all(
    BOOK.map(async (row) => {
      const res = await fetch(`https://api-mainnet.magiceden.dev/v2/collections/${row.symbol}/stats`, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      if (!res?.ok) return null;
      const body = (await res.json()) as { floorPrice?: number; listedCount?: number; volume7d?: number };
      const floor = sol(body.floorPrice);
      if (!(floor > 0)) return null;
      return { symbol: row.symbol, name: row.name, floor, listed: Number(body.listedCount) || 0, week: sol(body.volume7d) };
    }),
  );
  return rows.filter((row): row is NftFloor => Boolean(row)).sort((a, b) => b.week - a.week);
});

export const loadNftListings = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ symbol: z.string().min(2).max(80) }).parse(input))
  .handler(async ({ data }): Promise<NftListing[]> => {
    const res = await fetch(`https://api-mainnet.magiceden.dev/v2/collections/${encodeURIComponent(data.symbol)}/listings?offset=0&limit=8`, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (!res?.ok) return [];
    const body = (await res.json()) as Array<{ price?: number; tokenMint?: string; seller?: string; extra?: { img?: string } }>;
    if (!Array.isArray(body)) return [];
    return body
      .filter((row) => row.tokenMint && Number(row.price) > 0)
      .slice(0, 8)
      .map((row) => ({
        mint: row.tokenMint || "",
        price: Number(row.price) || 0,
        seller: row.seller || "",
        image: row.extra?.img || "",
      }));
  });
