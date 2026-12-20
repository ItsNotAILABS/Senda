/** Cost against profit. xAI rates checked 2026-12-15. Token counts are the shape of one askDesk turn, not an invoice. Trade bps match desk-fee.ts. Send math matches sendCut. */

const SEATS = [10, 20, 30, 40, 100, 1000] as const;
const DESK_USD = 0.02;

/** Published xAI rates per million tokens, prompts under 200k. */
export const XAI = {
  brief: { inPerM: 1.25, outPerM: 2.5 },
  desk: { inPerM: 2, outPerM: 6 },
} as const;

/** One model call. System prompt, a short history, a short answer. */
export const QUIET = { inTok: 3000, outTok: 500 };
/** The loop allows four calls. Tool results grow the prompt. This is the expensive shape. */
export const HEAVY = { inTok: 21_000, outTok: 1100 };

export const FREE_BRIEF = 10;
export const DAY_TURNS = 20;

const SEND_BPS = 10;
const DEEP_BPS = 5;

export function inferCost(tokens: { inTok: number; outTok: number }, rate: { inPerM: number; outPerM: number }): number {
  const usd = (tokens.inTok / 1_000_000) * rate.inPerM + (tokens.outTok / 1_000_000) * rate.outPerM;
  return Math.round(usd * 10_000) / 10_000;
}

/** 0.10% after $5, no ceiling. Under $5 is free. Same rule as a desk send. */
export function sendProfit(usd: number): number {
  if (!(usd >= 5)) return 0;
  const raw = (usd * SEND_BPS) / 10_000;
  const fee = Math.round(raw * 100) / 100;
  return fee >= 0.01 ? fee : Math.round(raw * 10_000) / 10_000;
}

/** A market fill is 0.10%. A maker order is 0.05%. A convert is free. Same lanes as desk-fee.ts. */
export function tradeProfit(usd: number, lane: "hand" | "agent" | "batch" | "order" | "convert" = "hand"): number {
  if (!(usd > 0) || lane === "convert") return 0;
  const bps = lane === "order" ? DEEP_BPS : 10;
  return Math.round(((usd * bps) / 10_000) * 10_000) / 10_000;
}

export type DayBook = {
  id: string;
  name: string;
  cost: number;
  revenue: number;
  profit: number;
  line: string;
};

export function dayBooks(_feeOn = false): DayBook[] {
  const quietDesk = inferCost(QUIET, XAI.desk);
  const quietBrief = inferCost(QUIET, XAI.brief);
  const chatCost = round4(DAY_TURNS * quietDesk);
  const chatRevenue = round4(DAY_TURNS * DESK_USD);
  const freeCost = round4(FREE_BRIEF * quietBrief);
  const send = sendProfit(200);
  const sendBig = sendProfit(1000);
  const hand = tradeProfit(25, "hand");
  const handBig = tradeProfit(250, "hand");
  const batch = tradeProfit(25, "batch");
  const agentBig = tradeProfit(250, "agent");
  const maker = tradeProfit(25, "order");
  return [
    { id: "chat", name: "Chat, 20 Desk turns", cost: chatCost, revenue: chatRevenue, profit: round4(chatRevenue - chatCost), line: "They pay $0.02. xAI costs about $0.009 on a quiet turn." },
    { id: "free", name: "10 free Brief turns", cost: freeCost, revenue: 0, profit: round4(-freeCost), line: "A day, when the account has no balance. Brief or Fast. Not Desk." },
    { id: "send", name: "Sends $200", cost: 0, revenue: send, profit: send, line: "0.10% on top. They receive the full amount. Under $5 is free." },
    { id: "send-big", name: "Sends $1,000", cost: 0, revenue: sendBig, profit: sendBig, line: "0.10% does not stop. A $1,000 send is $1.00, not $0.50." },
    { id: "trade-25", name: "You trade $25", cost: 0, revenue: hand, profit: hand, line: "0.10%. A market fill. The size does not waive it." },
    { id: "trade-250", name: "You trade $250", cost: 0, revenue: handBig, profit: handBig, line: "0.10%. Over $50 is not free." },
    { id: "trade-batch", name: "Agent batch $25", cost: 0, revenue: batch, profit: batch, line: "0.10%. A market fill. The batch is not a second fee and does not spend a credit." },
    { id: "trade-agent", name: "Agent trades $250", cost: 0, revenue: agentBig, profit: agentBig, line: "0.10% at any size. The agent is charged. This turn does not also spend an agent credit." },
    { id: "trade-order", name: "Limit, stop, or TWAP $25", cost: 0, revenue: maker, profit: maker, line: "0.05%. Maker orders. A limit that pays USDC asks Jupiter to take it on the fill." },
    { id: "trade-convert", name: "Convert $25", cost: 0, revenue: 0, profit: 0, line: "Free. A convert, and the automatic SOL top-up, are not a market." },
  ];
}

/** Theoretical week. Balances are log-even from $2 to $40,000, split into four equal groups. Not a census. */
export function traderBook(users: number) {
  const n = Math.max(0, Math.floor(users));
  const lo = Math.log(2);
  const hi = Math.log(40_000);
  const step = (hi - lo) / 4;
  const quietBrief = inferCost(QUIET, XAI.brief);
  let send = 0;
  let trade = 0;
  const bands = [0, 1, 2, 3].map((i) => {
    const a = Math.exp(lo + step * i);
    const b = Math.exp(lo + step * (i + 1));
    const mid = Math.exp((Math.log(a) + Math.log(b)) / 2);
    const count = n / 4;
    const move = mid * 0.1;
    const sendEach = sendProfit(move) * 4;
    const hand = tradeProfit(move, "hand") * 3;
    const batch = tradeProfit(move, "batch");
    send += sendEach * count;
    trade += (hand + batch) * count;
    return { mid: Math.round(mid), count, sendEach: round4(sendEach), tradeEach: round4(hand + batch) };
  });
  const chatCost = round4(n * 0.6 * 10 * 7 * quietBrief);
  send = round4(send);
  trade = round4(trade);
  return { users: n, send, trade, chatCost, profit: round4(send + trade - chatCost), bands };
}

export function seatDay(users: number, feeOn: boolean) {
  const n = Math.max(0, Math.floor(users));
  const rows = dayBooks(feeOn);
  const chat = rows.find((row) => row.id === "chat")!;
  const send = rows.find((row) => row.id === "send")!;
  const trade = rows.find((row) => row.id === "trade-250")!;
  const cost = round4(n * (chat.cost + send.cost + trade.cost));
  const revenue = round4(n * (chat.revenue + send.revenue + trade.revenue));
  return { users: n, cost, revenue, profit: round4(revenue - cost) };
}

export function seatDays(feeOn: boolean) {
  return SEATS.map((users) => seatDay(users, feeOn));
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
