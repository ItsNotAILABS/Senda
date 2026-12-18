/** One directory. A person, a wallet, a CLABE, or a handle lands on a rail that already exists. */

import { PublicKey } from "@solana/web3.js";
import { FIELD_CARDS, fieldCard } from "./card-field.ts";
import { MOVE_TOKENS } from "./money-tail.ts";
import { bridgeMove } from "./bridge-mechanics.ts";
import { ICP_LEDGERS } from "./icp-money.ts";
import { clabeOk } from "./spei.ts";

const BANKS: { id: string; title: string; reach: string }[] = [
  { id: "mx-spei", title: "Mexico SPEI", reach: "MXN. 10 to 25,000 USD. Fee 0.25 plus 35 bps." },
  { id: "gt-bank", title: "Guatemala Local transfer", reach: "GTQ. 10 to 15,000 USD. Fee 0.4 plus 45 bps." },
  { id: "sv-bank", title: "El Salvador Local transfer", reach: "USD. 10 to 15,000 USD. Fee 0.35 plus 40 bps." },
  { id: "us-ach", title: "United States ACH", reach: "USD. 10 to 25,000 USD. Fee 0.25 plus 25 bps." },
  { id: "br-pix", title: "Brazil Pix", reach: "BRL. 10 to 25,000 USD. Fee 0.3 plus 35 bps." },
  { id: "co-ach", title: "Colombia ACH", reach: "COP. 10 to 15,000 USD. Fee 0.4 plus 50 bps." },
  { id: "ar-cvu", title: "Argentina Transfers 3.0", reach: "ARS. 10 to 10,000 USD. Fee 0.5 plus 60 bps." },
  { id: "pe-cci", title: "Peru CCI", reach: "PEN. 10 to 15,000 USD. Fee 0.4 plus 50 bps." },
];

export type Rail = "phantom" | "person" | "house" | "notes" | "bearer" | "gift" | "agents" | "ramps" | "cards" | "icp" | "bridge" | "cli";

export type Node = {
  id: string;
  title: string;
  rail: Rail;
  signs: "phantom" | "base" | false;
  reach: string;
  href: string;
};

export type Match = {
  id: string;
  title: string;
  rail: Rail;
  signs: "phantom" | "base" | false;
  why: string;
  href: string;
  platform?: string;
  payee?: string;
  corridor?: string;
  address?: string;
  account?: Record<string, string>;
};

const APPS: { id: string; title: string; currencies: string }[] = [
  { id: "venmo", title: "Venmo", currencies: "USD" },
  { id: "cashapp", title: "Cash App", currencies: "USD" },
  { id: "chime", title: "Chime", currencies: "USD" },
  { id: "revolut", title: "Revolut", currencies: "USD, EUR, GBP, MXN" },
  { id: "wise", title: "Wise", currencies: "USD, EUR, GBP, MXN" },
  { id: "paypal", title: "PayPal", currencies: "USD, EUR, GBP" },
  { id: "zelle", title: "Zelle", currencies: "USD" },
  { id: "xmoney", title: "X Money", currencies: "USD" },
  { id: "monzo", title: "Monzo", currencies: "GBP" },
  { id: "upi", title: "UPI", currencies: "INR" },
  { id: "alipay", title: "Alipay", currencies: "CNY" },
];

const UPI = new Set(["okaxis", "okhdfcbank", "okicici", "oksbi", "ybl", "ibl", "axl", "paytm", "upi", "apl", "waicici"]);

export function networkMap(): Node[] {
  const apps: Node[] = APPS.map((row) => ({
    id: `app-${row.id}`,
    title: row.title,
    rail: "person",
    signs: "base",
    reach: `${row.currencies}. They do not open a wallet.`,
    href: "/payments",
  }));
  const banks: Node[] = BANKS.map((row) => ({
    id: row.id,
    title: row.title,
    rail: "house",
    signs: "phantom",
    reach: row.reach,
    href: "/payments/house",
  }));
  return [
    { id: "wallet", title: "Solana wallet", rail: "phantom", signs: "phantom", reach: "USDC. Phantom signs.", href: "/payments" },
    { id: "cli", title: "Senda key", rail: "cli", signs: false, reach: "Devnet SOL, 0.01 to 0.25. Devnet USDC, $0.01 to $5. The CLI signs. Phantom does not.", href: "/vault" },
    ...apps,
    ...banks,
    { id: "notes", title: "Blinded notes", rail: "notes", signs: false, reach: "A purse. The handoff is not a transfer.", href: "/private" },
    { id: "bearer", title: "Bearer", rail: "bearer", signs: false, reach: "The code is the money.", href: "/private" },
    { id: "gift", title: "Claim link", rail: "gift", signs: "phantom", reach: "A link. They do not need a seed.", href: "/payments/gift" },
    { id: "moneygram", title: "MoneyGram pickup", rail: "ramps", signs: "phantom", reach: "USDC cash-out. A reference appears only after Ramps says completed. No key, no reference.", href: "/payments/rails" },
    { id: "agents", title: "Agent", rail: "agents", signs: false, reach: "The harness queues. A person signs.", href: "/agents" },
    ...FIELD_CARDS.map((row) => ({
      id: `card-${row.id}`,
      title: row.name,
      rail: "cards" as const,
      signs: row.lanes.some((lane) => lane.chain === "solana") ? ("phantom" as const) : row.lanes.length ? ("base" as const) : (false as const),
      reach: row.lanes.length ? row.lanes.map((lane) => `${lane.asset} on ${lane.chain}`).join(", ") : row.closed || "No send.",
      href: "/cards/rails",
    })),
    ...ICP_LEDGERS.map((row) => ({
      id: `icp-${row.symbol.toLowerCase()}`,
      title: row.symbol,
      rail: "icp" as const,
      signs: false as const,
      reach: row.line,
      href: "/clearing",
    })),
  ];
}

function solana(value: string): string | null {
  try {
    return new PublicKey(value).toBase58();
  } catch {
    return null;
  }
}

function email(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function planeOf(rail: Rail): string {
  if (rail === "phantom" || rail === "cli") return "Sign";
  if (rail === "person" || rail === "house" || rail === "ramps") return "Reach";
  if (rail === "bridge") return "Bridge";
  if (rail === "cards") return "Cards";
  if (rail === "notes" || rail === "bearer" || rail === "gift") return "Private";
  if (rail === "agents") return "Clear";
  return "ICP";
}
export const PLANES: { name: string; line: string }[] = [
  { name: "Sign", line: "Phantom signs Solana USDC and SOL, and USDC that is already on Ethereum, Base, or BNB. The CLI key signs devnet only." },
  { name: "Reach", line: "A cashtag, email, UPI id, or paypal.me becomes a Base plan. A CLABE, Pix key, CCI, or CBU becomes a house quote." },
  { name: "Bridge", line: "Circle burns and mints native USDC. Solana to Ethereum or Base can be signed. Ethereum back to Solana is quoted and not burned." },
  { name: "Cards", line: "Their Visa. You paste the address they show. MPay and SolCard can be signed. A card with no named chain stays closed." },
  { name: "Private", line: "A note or a bearer code moves by possession. The chain only backs it." },
  { name: "Clear", line: "Parallax checks the size, the impact, and the budget before an agent is allowed to ask for a signature. It does not hold the key." },
  { name: "ICP", line: "The chain-key ledgers can be read. An ICRC transfer is not signed here." },
];

export function routeWho(raw: string): Match[] {
  const who = raw.trim();
  if (!who) return [];
  const matches: Match[] = [];
  const bridge = who.match(/^bridge:([a-z]+):([a-z]+)$/i);
  if (bridge) {
    const move = bridgeMove(bridge[1], bridge[2]);
    matches.push({
      id: `bridge-${bridge[1].toLowerCase()}-${bridge[2].toLowerCase()}`,
      title: move.mechanic === "refused" ? "No bridge" : "Bridge",
      rail: "bridge",
      signs: move.signatures > 0 && move.mechanic !== "refused" ? "phantom" : false,
      why: move.line,
      href: "/invest",
    });
    return matches;
  }
  const cardAsk = who.match(/^card:(.+)$/i);
  if (cardAsk) {
    const card = fieldCard(cardAsk[1].toLowerCase());
    if (!card) return [];
    const signs = card.lanes.some((lane) => lane.chain === "solana") ? "phantom" : card.lanes.length ? "base" : false;
    matches.push({
      id: `card-${card.id}`,
      title: card.name,
      rail: "cards",
      signs,
      why: card.closed || card.lanes.map((lane) => `${lane.asset} on ${lane.chain}`).join(", "),
      href: "/cards/rails",
    });
    return matches;
  }
  const ledger = ICP_LEDGERS.find((row) => row.symbol.toLowerCase() === who.toLowerCase() || row.ledger === who);
  if (ledger) {
    matches.push({
      id: `icp-${ledger.symbol.toLowerCase()}`,
      title: ledger.symbol,
      rail: "icp",
      signs: false,
      why: ledger.line,
      href: "/clearing",
    });
    return matches;
  }
  const token = MOVE_TOKENS.find((row) => row.symbol.toLowerCase() === who.toLowerCase());
  if (token) {
    matches.push({
      id: `move-${token.symbol.toLowerCase()}`,
      title: token.symbol,
      rail: "phantom",
      signs: "phantom",
      why: token.line,
      href: "/payments",
    });
    return matches;
  }
  const pay = who.match(/^solana:([1-9A-HJ-NP-Za-km-z]+)/);
  const address = solana(pay?.[1] || who);
  if (address) {
    matches.push({
      id: "wallet",
      title: "Solana wallet",
      rail: "phantom",
      signs: "phantom",
      why: "This is a Solana address. USDC leaves the wallet that signs.",
      href: "/payments",
      address,
    });
    return matches;
  }
  const paypal = who.match(/^(?:https?:\/\/)?(?:www\.)?paypal\.me\/([A-Za-z0-9._-]{2,40})/i);
  if (paypal) {
    matches.push({
      id: "app-paypal",
      title: "PayPal",
      rail: "person",
      signs: "base",
      why: "A paypal.me name. Base USDC goes to escrow. They get it on PayPal.",
      href: "/payments",
      platform: "paypal",
      payee: paypal[1],
    });
    return matches;
  }
  if (who.startsWith("$") && who.length > 1) {
    const payee = who.slice(1);
    for (const id of ["cashapp", "chime"] as const) {
      matches.push({
        id: `app-${id}`,
        title: id === "cashapp" ? "Cash App" : "Chime",
        rail: "person",
        signs: "base",
        why: "A cashtag. Cash App is the usual one. Chime uses the same mark.",
        href: "/payments",
        platform: id,
        payee,
      });
    }
    return matches;
  }
  const at = who.lastIndexOf("@");
  if (at > 0 && UPI.has(who.slice(at + 1).toLowerCase())) {
    matches.push({
      id: "app-upi",
      title: "UPI",
      rail: "person",
      signs: "base",
      why: "A UPI id. They get rupees in the app that owns this handle.",
      href: "/payments",
      platform: "upi",
      payee: who,
    });
    return matches;
  }
  if (email(who)) {
    matches.push({
      id: "app-zelle",
      title: "Zelle",
      rail: "person",
      signs: "base",
      why: "An email. Zelle only if this address is enrolled.",
      href: "/payments",
      platform: "zelle",
      payee: who,
    });
    matches.push({
      id: "br-pix",
      title: "Brazil Pix",
      rail: "house",
      signs: "phantom",
      why: "An email can also be a Pix key. The house quotes it. It is not Zelle.",
      href: "/payments/house",
      corridor: "br-pix",
      account: { pix: who },
    });
    return matches;
  }
  const digits = who.replace(/\D/g, "");
  if (digits.length === who.length || digits.length === who.replace(/[\s-]/g, "").length) {
    if (digits.length === 18 && clabeOk(digits)) {
      matches.push({
        id: "mx-spei",
        title: "Mexico SPEI",
        rail: "house",
        signs: "phantom",
        why: "A CLABE that checks. You sign USDC. The house quotes the pesos.",
        href: "/payments/house",
        corridor: "mx-spei",
        account: { clabe: digits },
      });
    } else if (digits.length === 22) {
      matches.push({
        id: "ar-cvu",
        title: "Argentina Transfers 3.0",
        rail: "house",
        signs: "phantom",
        why: "22 digits. Treated as a CBU or CVU.",
        href: "/payments/house",
        corridor: "ar-cvu",
        account: { cvu: digits },
      });
    } else if (digits.length === 20) {
      matches.push({
        id: "pe-cci",
        title: "Peru CCI",
        rail: "house",
        signs: "phantom",
        why: "20 digits. Treated as a CCI.",
        href: "/payments/house",
        corridor: "pe-cci",
        account: { cci: digits },
      });
    } else if (digits.length === 11 || digits.length === 14) {
      matches.push({
        id: "br-pix",
        title: "Brazil Pix",
        rail: "house",
        signs: "phantom",
        why: digits.length === 11 ? "11 digits. Treated as a CPF Pix key." : "14 digits. Treated as a CNPJ Pix key.",
        href: "/payments/house",
        corridor: "br-pix",
        account: { pix: digits },
      });
    }
    if (matches.length) return matches;
  }
  if (who.startsWith("@") && who.length > 1) {
    const payee = who.slice(1);
    for (const row of [
      ["venmo", "Venmo"],
      ["wise", "Wise"],
      ["xmoney", "X Money"],
    ] as const) {
      matches.push({
        id: `app-${row[0]}`,
        title: row[1],
        rail: "person",
        signs: "base",
        why: "An @ handle. Venmo, Wise, and X Money all use one. Pick the app they actually have.",
        href: "/payments",
        platform: row[0],
        payee: who,
      });
    }
  }
  return matches;
}
