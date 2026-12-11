/** Senda's own book, as rules. This module does not build a Solana transaction. */

export const BOOK_PROGRAM = "3nDZtLp5ES5GqPYFLtcidSZW7ef773jB3LvnzMxgy4qn";
export const BOOK_SIDE = 64;
export const BOOK_FILLS = 32;
export const TAKER_BPS = 10;

export type Side = "bid" | "ask";
export type OrderKind = "limit" | "market" | "ioc" | "fok" | "post";
export type Stp = "cancel-taker" | "cancel-maker" | "cancel-both";

export type Resting = { id: string; side: Side; price: number; size: number; at: number; trader: string };
export type Fill = { maker: string; price: number; size: number; fee: number };

export type TakeResult = {
  fills: Fill[];
  book: Resting[];
  rested: boolean;
  error?: string;
};

function feeOf(quote: number): number {
  return Math.floor((quote * TAKER_BPS) / 10_000);
}

function sorted(rows: Resting[], side: Side): Resting[] {
  return rows
    .filter((row) => row.side === side)
    .sort((a, b) => (a.price === b.price ? a.at - b.at : side === "ask" ? a.price - b.price : b.price - a.price));
}

/** One placement. At most 32 fills. A fill is at the maker's price. The taker keeps the improvement. */
export function place(
  book: Resting[],
  order: { id: string; side: Side; kind: OrderKind; price: number; size: number; at: number; trader: string; stp?: Stp },
): TakeResult {
  if (!(order.size > 0) || !Number.isInteger(order.price) || order.price < 0) return { fills: [], book, rested: false, error: "Price is an atom and size has to be above zero." };
  const stp = order.stp || "cancel-taker";
  const against = order.side === "bid" ? "ask" : "bid";
  let makers = sorted(book, against).map((row) => ({ ...row }));
  const same = book.filter((row) => row.side === order.side);
  const fills: Fill[] = [];
  let left = order.size;
  const crossed = (price: number) => (order.kind === "market" || order.kind === "ioc" || order.kind === "fok" ? true : order.side === "bid" ? price <= order.price : price >= order.price);

  if (order.kind === "post" && makers.some((row) => crossed(row.price) && row.trader !== order.trader)) {
    return { fills: [], book, rested: false, error: "Post-only would take. Nothing was placed." };
  }

  const used: string[] = [];
  for (const maker of makers) {
    if (left <= 0 || fills.length >= BOOK_FILLS || !crossed(maker.price)) break;
    if (maker.trader === order.trader) {
      if (stp === "cancel-taker") return { fills: [], book, rested: false, error: "Self-trade. The taker was cancelled." };
      if (stp === "cancel-maker") {
        used.push(maker.id);
        continue;
      }
      return { fills: [], book: book.filter((row) => row.id !== maker.id && row.trader !== order.trader), rested: false, error: "Self-trade. Both were cancelled." };
    }
    const size = Math.min(left, maker.size);
    fills.push({ maker: maker.id, price: maker.price, size, fee: feeOf(maker.price * size) });
    left -= size;
    if (size === maker.size) used.push(maker.id);
    else maker.size -= size;
  }

  if (order.kind === "fok" && left > 0) return { fills: [], book, rested: false, error: "Fill-or-kill could not take the whole size. Nothing was filled." };
  const nextMakers = makers.filter((row) => !used.includes(row.id) && row.size > 0);
  let rested = false;
  let nextSame = same;
  if (left > 0 && (order.kind === "limit" || order.kind === "post")) {
    if (same.length >= BOOK_SIDE) return { fills, book: [...nextSame, ...nextMakers], rested: false, error: "That side already holds 64. The remainder was not rested." };
    nextSame = [...same, { id: order.id, side: order.side, price: order.price, size: left, at: order.at, trader: order.trader }];
    rested = true;
  }
  return { fills, book: [...nextSame, ...nextMakers], rested };
}
