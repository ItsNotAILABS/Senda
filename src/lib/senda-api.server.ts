/** One door. Phantom signs. The other universes are the ones already in the app. */

import { noteIssue, noteReissue, noteStatus } from "@/lib/ecash-desk";
import { fetchEquityBook } from "@/lib/equities";
import { quoteHouse } from "@/lib/house-book.server";
import { CORRIDORS, HOUSE_RULES } from "@/lib/house-rails";
import { quoteExact } from "@/lib/dflow";
import { USDC } from "@/lib/jup-exec";
import { networkMap, routeWho } from "@/lib/network";
import { planPerson, quotePerson } from "@/lib/person-pay";
import { FIELD_CARDS, quoteCard } from "@/lib/card-field";
import { usdcPayLink } from "@/lib/solana-pay";
import { SOLANA_OPS } from "@/lib/api-catalog";
import { solanaService } from "@/lib/solana-services";

export const SENDA_API = {
  service: "senda",
  version: "1",
  signs: false,
  line: "One call. Phantom signs the transaction. Senda does not hold the key.",
  universes: [
    { id: "phantom", ops: ["pay"], line: "A Solana Pay request for USDC. Phantom signs it." },
    { id: "notes", ops: ["status", "issue", "reissue"], line: "Blinded notes. Send a hidden number, not a wallet." },
    { id: "bearer", ops: ["open"], line: "The code is the money. This API does not mint the secret." },
    { id: "house", ops: ["corridors", "quote"], line: "The corridors already on the house book." },
    { id: "stocks", ops: ["book", "order"], line: "The names this desk already lists. The order is a DFlow transaction Phantom signs." },
    { id: "network", ops: ["map", "route"], line: "The directory of rails, and which one reaches a person." },
    { id: "person", ops: ["quote", "plan"], line: "Base USDC into escrow. They get paid on an app they already have. Senda does not sign." },
    { id: "agents", ops: ["desk"], line: "The harness stays at /api/mcp. This door only points at it." },
    { id: "cards", ops: ["sheet", "quote"], line: "Outside cards. The quote names the chain. Phantom or the EVM wallet signs. Senda does not issue the Visa." },
    { id: "solana", ops: SOLANA_OPS.map((row) => row.id), line: "The same Solana reads the REST API and MCP call. Prices, holders, wallets, history, fees, risk. Senda does not sign." },
  ],
} as const;

type Call = {
  universe?: string;
  op?: string;
  to?: string;
  usd?: number;
  memo?: string;
  blinded?: string;
  denom?: number;
  note?: string;
  blinds?: { blinded?: string; denom?: number }[];
  corridor?: string;
  account?: Record<string, string>;
  direction?: string;
  inputMint?: string;
  outputMint?: string;
  amount?: number;
  owner?: string;
  q?: string;
  who?: string;
  payee?: string;
  platform?: string;
  card?: string;
  chain?: string;
  asset?: string;
  currency?: string;
};

function bad(error: string, status = 400) {
  return { status, body: { error, signs: false } };
}

export async function sendaCall(input: Call): Promise<{ status: number; body: unknown }> {
  const universe = input.universe || "";
  const op = input.op || "";
  if (universe === "phantom" && op === "pay") {
    const usd = Number(input.usd);
    const to = String(input.to || "").trim();
    if (!(usd > 0) || usd > 5000) return bad("Enter a USDC amount up to 5000.");
    if (to.length < 32) return bad("That is not a Solana address.");
    return {
      status: 200,
      body: {
        universe,
        op,
        signs: "phantom",
        request: usdcPayLink(to, usd, String(input.memo || "senda").slice(0, 80)),
      },
    };
  }
  if (universe === "notes" && op === "status") {
    return { status: 200, body: { universe, op, signs: false, ...(await noteStatus()) } };
  }
  if (universe === "notes" && op === "issue") {
    const blinded = String(input.blinded || "");
    if (!/^\d+$/.test(blinded)) return bad("Send the blinded number.");
    const issued = await noteIssue(blinded, Number(input.denom));
    return { status: 200, body: { universe, op, signs: false, ...issued } };
  }
  if (universe === "notes" && op === "reissue") {
    const blinds = Array.isArray(input.blinds) ? input.blinds : [];
    const clean = blinds.map((row) => ({ blinded: String(row.blinded || ""), denom: Number(row.denom) }));
    if (!clean.length || clean.some((row) => !/^\d+$/.test(row.blinded))) return bad("Send the new blinded numbers.");
    const swapped = await noteReissue(String(input.note || ""), clean);
    return { status: 200, body: { universe, op, signs: false, ...swapped } };
  }
  if (universe === "bearer" && op === "open") {
    return {
      status: 200,
      body: {
        universe,
        op,
        signs: false,
        path: "/private",
        line: "Make the key in the browser. The secret stays after the hash. This API will not generate it.",
      },
    };
  }
  if (universe === "house" && op === "corridors") {
    return {
      status: 200,
      body: {
        universe,
        op,
        signs: false,
        rules: HOUSE_RULES,
        corridors: CORRIDORS.map((row) => ({ id: row.id, country: row.country, rail: row.rail, ccy: row.ccy, minUsd: row.minUsd, maxUsd: row.maxUsd })),
      },
    };
  }
  if (universe === "house" && op === "quote") {
    const quoted = await quoteHouse({
      corridor: String(input.corridor || ""),
      usd: Number(input.usd),
      account: input.account && typeof input.account === "object" ? input.account : {},
      direction: input.direction === "in" ? "in" : "out",
    });
    if ("error" in quoted) return bad(quoted.error);
    return { status: 200, body: { universe, op, signs: "phantom", quote: quoted } };
  }
  if (universe === "stocks" && op === "book") {
    const book = await Promise.race([
      fetchEquityBook(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The stock book did not answer.")), 8000)),
    ]);
    const q = String(input.q || "").trim().toLowerCase();
    const stocks = book.stocks
      .filter((row) => !q || row.symbol.toLowerCase().includes(q) || row.name.toLowerCase().includes(q))
      .slice(0, 40)
      .map((row) => ({ symbol: row.symbol, name: row.name, mint: row.mint, open: row.open, halted: row.halted }));
    return { status: 200, body: { universe, op, signs: false, usdc: USDC, stocks } };
  }
  if (universe === "stocks" && op === "order") {
    const order = await quoteExact({
      inputMint: String(input.inputMint || USDC),
      outputMint: String(input.outputMint || ""),
      amount: Number(input.amount),
      owner: input.owner ? String(input.owner) : undefined,
    });
    if (!order.ok) return bad(order.reason);
    return {
      status: 200,
      body: {
        universe,
        op,
        signs: order.transaction ? "phantom" : false,
        venue: order.venue,
        inAmount: order.inAmount,
        outAmount: order.outAmount,
        priceImpactPct: order.priceImpactPct,
        transaction: order.transaction,
        line: order.transaction ? "Phantom signs this transaction. Senda does not." : "DFlow quoted it and did not return a transaction.",
      },
    };
  }
  if (universe === "network" && op === "map") {
    return { status: 200, body: { universe, op, signs: false, nodes: networkMap() } };
  }
  if (universe === "network" && op === "route") {
    return { status: 200, body: { universe, op, signs: false, matches: routeWho(String(input.who || "")) } };
  }
  if (universe === "person" && op === "quote") {
    const quoted = await quotePerson({ platform: String(input.platform || ""), currency: String(input.currency || "USD"), usd: Number(input.usd) });
    return { status: 200, body: { universe, op, ...quoted } };
  }
  if (universe === "person" && op === "plan") {
    const built = await planPerson({
      platform: String(input.platform || ""),
      currency: String(input.currency || "USD"),
      usd: Number(input.usd),
      payee: String(input.payee || ""),
    });
    return { status: 200, body: { universe, op, ...built, line: "Sign these on Base, in order. Senda does not." } };
  }
  if (universe === "agents" && op === "desk") {
    return { status: 200, body: { universe, op, signs: false, mcp: "/api/mcp", line: "Call the harness there. It queues. Phantom signs." } };
  }
  if (universe === "cards" && op === "sheet") {
    return {
      status: 200,
      body: {
        universe,
        op,
        signs: false,
        cards: FIELD_CARDS.map((row) => ({ id: row.id, name: row.name, lanes: row.lanes, closed: row.closed || "", fees: row.fees })),
      },
    };
  }
  if (universe === "cards" && op === "quote") {
    const quoted = quoteCard(String(input.card || input.q || ""), String(input.chain || ""), Number(input.usd ?? input.amount), input.asset ? String(input.asset) : undefined);
    return { status: quoted.ok ? 200 : 400, body: { universe, op, ...quoted } };
  }
  if (universe === "solana") {
    const bag = input as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const key of ["mint", "mints", "address", "from", "to", "amount", "side", "limit", "span", "usd", "cap", "legs", "asset", "taker", "account", "signed"]) {
      if (bag[key] != null && bag[key] !== "") params[key] = String(bag[key]);
    }
    try {
      const body = await solanaService(op, params);
      return { status: 200, body: { universe, op, signs: false, ...body } };
    } catch (error) {
      const message = error instanceof Error ? error.message : "The node did not answer.";
      return bad(message === "retry" ? "retry" : message, message === "retry" ? 429 : 400);
    }
  }
  return bad("That universe is not on this door.");
}
