import type { HouseListing } from "@/lib/sol-house";

const SOL = "So11111111111111111111111111111111111111112";
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

function major(symbol: string, name: string, mint: string): HouseListing {
  return {
    id: mint,
    venue: "tessera",
    mint,
    symbol,
    name,
    question: "",
    description: "",
    last: 0,
    mark: 0,
    premium: 0,
    valuation: 0,
    holders: 0,
    liquidity: 0,
    change24h: null,
    url: "",
    swapUrl: "",
    sector: "spot",
    image: "",
  };
}

/** Priced names, plus SOL and JUP so an agent can queue them even when the house list is only PreStocks. */
export function withMajors(names: HouseListing[]): HouseListing[] {
  const live = names.filter((row) => row.mint && row.last > 0);
  const have = new Set(live.map((row) => row.symbol.toUpperCase()));
  const extra = [major("SOL", "Solana", SOL), major("JUP", "Jupiter", JUP)].filter((row) => !have.has(row.symbol));
  return [...live, ...extra];
}

/** What the other desks are doing. An agent can read this. It cannot click the page. */
export function pageBrief(text: string): string {
  const lower = text.toLowerCase();
  if (/\bupi\b|\bindia\b/.test(lower)) {
    return "UPI is not connected. An agent cannot pay or trade through UPI. India can still take USDC at a Solana address from Send. That is a wallet send, not UPI.";
  }
  return [
    "Say look, then a token, a Solana address, a signature, or an https page. That read hits the chain or the public page. It does not sign.",
    "Trade is spot, perps, and PreStocks. Say buy SOL $25 and I queue it. You still sign.",
    "Send is an address, or a bearer code. The person who funds the code pays the SOL fee, so the receiver does not need SOL.",
    "World is the rails that are actually on. UPI is not one of them.",
    "Shield reads a signature. It does not name a person and it does not get funds back.",
  ].join("\n");
}

export function asksPage(text: string): boolean {
  return /\bwhat'?s going on\b|\bread the page|\bread pages\b|\bpages\b|\bwhere am i\b|\bupi\b|\bindia\b/i.test(text);
}
