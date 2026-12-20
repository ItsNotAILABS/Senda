import { PublicKey } from "@solana/web3.js";
import { paySol, payToken, payUsdc } from "@/lib/solana-pay";
import { gateSpend, spendCap } from "@/lib/spend-cap";
import { resolveTag } from "@/lib/wallet-tag";

/** A crypto send the agent can queue. Phantom signs it. This file does not hold a key. */

export type PayBag = {
  symbol: string;
  mint: string;
  decimals: number;
  ui: number | null;
  last: number | null;
};

export type CryptoSend = {
  symbol: string;
  kind: "sol" | "usdc" | "spl";
  mint: string;
  decimals: number;
  amount: number;
  usd: number;
  to: string;
  why: string;
};

const SOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const STABLE: Record<string, { mint: string; decimals: number }> = {
  USDC: { mint: USDC, decimals: 6 },
  USDT: { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 },
  PYUSD: { mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo", decimals: 6 },
  USDG: { mint: "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH", decimals: 6 },
  USD1: { mint: "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB", decimals: 6 },
};

function addressOf(text: string): string | null {
  const hit = text.match(/\b([1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  if (!hit) return null;
  try {
    return new PublicKey(hit[1]).toBase58();
  } catch {
    return null;
  }
}

function word(text: string, symbol: string): boolean {
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^A-Za-z0-9])${escaped}([^A-Za-z0-9]|$)`, "i").test(text);
}

function amountNear(text: string): number | null {
  const hits = [...text.matchAll(/(?:^|[\s$])(\d+(?:\.\d+)?)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => Number.isFinite(n) && n > 0);
  return hits[0] ?? null;
}

/** Null when the sentence is not a send. An error when it is a send and it cannot be queued. */
export function parsePay(text: string, input: { them?: string; bag: PayBag[]; cap: number }): CryptoSend | { error: string } | null {
  if (!/\b(send|pay|transfer)\b/i.test(text)) return null;
  const tagged = text.match(/@([a-z0-9_]{2,16})/i);
  const taggedTo = tagged ? resolveTag(tagged[1]) : "";
  const them = input.them && input.them.length >= 32 ? input.them : "";
  const to = addressOf(text) || taggedTo || (them && /\b(them|him|her|this person|this user|the chat|here)\b/i.test(text) ? them : "");
  if (!to) return { error: "Name the Solana address, or a tag like @desk." };
  const bag = [...input.bag].sort((a, b) => b.symbol.length - a.symbol.length);
  const named = bag.find((row) => row.symbol && word(text, row.symbol));
  const stable = Object.keys(STABLE).find((symbol) => word(text, symbol));
  const sol = word(text, "SOL") || word(text, "solana");
  const dollars = text.match(/\$\s*(\d+(?:\.\d{1,2})?)/);
  const symbol = sol ? "SOL" : stable || named?.symbol || (dollars ? "USDC" : "");
  if (!symbol) return { error: "Name the asset. SOL, USDC, or a token in the wallet." };
  const amount = dollars && symbol === "USDC" ? Number(dollars[1]) : amountNear(text.replace(/\$/g, " "));
  if (!(amount && amount > 0)) return { error: `Say how much ${symbol}. Nothing was queued.` };
  const row = bag.find((item) => item.symbol.toUpperCase() === symbol.toUpperCase());
  const known = STABLE[symbol.toUpperCase()];
  const kind: CryptoSend["kind"] = symbol.toUpperCase() === "SOL" ? "sol" : symbol.toUpperCase() === "USDC" ? "usdc" : "spl";
  const mint = kind === "sol" ? SOL : known?.mint || row?.mint || "";
  const decimals = kind === "sol" ? 9 : known?.decimals || row?.decimals || 0;
  if (kind === "spl" && (!mint || !decimals)) return { error: `${symbol} is not in this wallet, so it was not queued.` };
  if (row?.ui != null && amount > row.ui) return { error: `The wallet holds ${row.ui} ${symbol}. ${amount} was not queued.` };
  const last = kind === "usdc" || known ? 1 : row?.last ?? null;
  const marked = last && last > 0 ? Math.round(amount * last * 100) / 100 : 0;
  const gate = gateSpend({ kind, symbol, amount, usd: kind === "usdc" ? amount : marked, cap: input.cap });
  if (!gate.ok) return { error: gate.line };
  const why = `${gate.line} To ${to.slice(0, 4)}…${to.slice(-4)}.`;
  return { symbol: symbol.toUpperCase() === "SOLANA" ? "SOL" : symbol.toUpperCase(), kind, mint, decimals, amount, usd: gate.usd, to, why };
}

/** Phantom signs. SOL, USDC, or an SPL the wallet holds. */
export async function signPay(owner: string, order: CryptoSend): Promise<string> {
  const dest = order.to.startsWith("@") ? resolveTag(order.to) : order.to;
  if (!dest || dest.length < 32) throw new Error("No address on that send. A tag has to be on a wallet that signed in.");
  if (!(order.amount > 0)) throw new Error("No amount on that send.");
  const gate = gateSpend({
    kind: order.kind,
    symbol: order.symbol,
    amount: order.amount,
    usd: order.kind === "usdc" ? order.amount : order.usd,
    cap: spendCap(),
  });
  if (!gate.ok) throw new Error(gate.line);
  if (order.kind === "sol") return paySol({ owner, to: dest, sol: order.amount });
  if (order.kind === "usdc") {
    const done = await payUsdc({ owner, to: dest, usd: order.amount, memo: "Senda agent" });
    return done.signature;
  }
  const done = await payToken({
    owner,
    to: dest,
    mint: order.mint,
    symbol: order.symbol,
    amount: order.amount,
    decimals: order.decimals,
  });
  return done.signature;
}
