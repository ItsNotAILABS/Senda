/** What each outside card will take. The asset is enforced. The amount is the amount. */

import { PublicKey } from "@solana/web3.js";

export type CardAsset = { symbol: string; mint: string; decimals: number; native?: boolean; cap: number };

const USDC: CardAsset = { symbol: "USDC", mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6, cap: 200_000 };
const USDT: CardAsset = { symbol: "USDT", mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6, cap: 200_000 };

export const CARD_BOOK: Record<string, { name: string; assets: CardAsset[]; address: boolean }> = {
  jupiter: { name: "Jupiter", address: true, assets: [USDC] },
  avici: { name: "Avici", address: true, assets: [USDC] },
  kast: { name: "KAST", address: true, assets: [USDC] },
  xplace: {
    name: "XPlace",
    address: true,
    assets: [
      USDT,
      { symbol: "SOL", mint: "", decimals: 9, native: true, cap: 500 },
      { symbol: "wETH", mint: "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", decimals: 8, cap: 20 },
      { symbol: "cbBTC", mint: "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", decimals: 8, cap: 1 },
      { symbol: "jitoSOL", mint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn", decimals: 9, cap: 500 },
    ],
  },
  fuse: { name: "Fuse", address: true, assets: [USDC] },
  rain: { name: "Rain", address: true, assets: [USDC] },
  bridge: { name: "Bridge", address: true, assets: [USDC] },
  mpay: { name: "MPay", address: true, assets: [{ symbol: "SOL", mint: "", decimals: 9, native: true, cap: 20 }] },
  solcard: {
    name: "SolCard",
    address: true,
    assets: [{ ...USDC, cap: 10_000 }, { symbol: "SOL", mint: "", decimals: 9, native: true, cap: 20 }],
  },
};

export type CardDoor = "send" | "handoff" | "swap" | "one-way";

export const CARD_TERMS: Record<string, { name: string; stack: string; door: CardDoor; href: string; holds: string }> = {
  jupiter: {
    name: "Jupiter",
    stack: "Rain",
    door: "send",
    href: "https://jup.ag",
    holds: "Visa issued by Rain. The Spend balance is theirs after the top-up. In August 2026 an old Rain Solana card contract was drained. Rain refunded it. A send here is USDC to the address Jupiter shows.",
  },
  avici: {
    name: "Avici",
    stack: "Rain",
    door: "handoff",
    href: "https://avici.money",
    holds: "Same Rain stack. Their Visa is secured by USDC in an escrow they show. There is no public API. The top-up leaves this wallet.",
  },
  kast: {
    name: "KAST",
    stack: "Rain",
    door: "handoff",
    href: "https://www.kast.xyz",
    holds: "Outside the US this is the Rain stack. A deposit becomes a custodial dollar claim on KAST. This desk does not attach an affiliate code.",
  },
  xplace: {
    name: "XPlace",
    stack: "Kamino",
    door: "send",
    href: "https://x.place",
    holds: "This is x.place. Collateral is USDT, SOL, wETH, cbBTC, or jitoSOL in Kamino. XPlace says it cannot move that balance. It is not the Rain stack. USDC is refused here.",
  },
  phantom: {
    name: "Phantom",
    stack: "Bridge",
    door: "swap",
    href: "https://phantom.com",
    holds: "Lead Bank issues the Visa. Bridge runs the CASH token. The card is Phantom’s product and is not called from here. The swap leaves CASH in this wallet.",
  },
  fuse: {
    name: "Fuse",
    stack: "Bridge",
    door: "one-way",
    href: "https://fusewallet.com",
    holds: "Same Lead Bank and Bridge stack. Fuse does not open a signer to other apps. USDC sent to the vault address they show does not come back from this desk.",
  },
  mpay: {
    name: "MPay",
    stack: "Visa",
    door: "send",
    href: "",
    holds: "SOL on Solana. USDC on Ethereum, Base, and BNB. Not Solana USDC. The Visa is theirs. The fee was not on the sheet.",
  },
  solcard: {
    name: "SolCard",
    stack: "Visa",
    door: "send",
    href: "",
    holds: "Solana USDC or SOL, to the address their app shows. They may keep 5% plus $10. Idle balances on their sheet can fall after 90 days. This desk cannot reverse it.",
  },
};

const DESK = "https://senda.pocketnova.app";

export function phantomBrowse(url: string): string {
  return `https://phantom.com/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(DESK)}`;
}

export function phantomToken(mint: string, chain = "solana"): string {
  return `https://phantom.com/tokens/${chain}/${mint}`;
}

export function bindCardSend(input: { program: string; symbol: string; dest: string; amount: number }): { name: string; asset: CardAsset; dest: string } {
  const book = CARD_BOOK[input.program];
  if (!book) throw new Error("That card is not on this desk.");
  const asset = book.assets.find((row) => row.symbol === input.symbol);
  if (!asset) throw new Error(`${book.name} does not take ${input.symbol} from this desk.`);
  if (input.program === "xplace" && input.symbol === "USDC") throw new Error("XPlace does not take USDC from this desk.");
  let dest = "";
  try {
    dest = new PublicKey(input.dest.trim()).toBase58();
  } catch {
    throw new Error(`Paste the address ${book.name} is showing.`);
  }
  if (!(input.amount > 0) || input.amount > asset.cap) throw new Error(`Send up to ${asset.cap} ${asset.symbol}.`);
  return { name: book.name, asset, dest };
}
