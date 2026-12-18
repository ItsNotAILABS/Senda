import { BOOK_FILLS, BOOK_PROGRAM, BOOK_SIDE, TAKER_BPS } from "@/lib/own-book";

/** The book Senda owns. This card does not ask for a signature. The instruction layout is not on this desk. */
export function OwnBookCard() {
  return (
    <section className="mb-4 max-w-xl rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Venue</p>
      <h2 className="mt-1 text-lg font-semibold">Senda’s book, next to Jupiter</h2>
      <p className="mt-2 text-sm text-white/60">
        A name on this page is still a Jupiter quote. The book is a separate program, {BOOK_SIDE} orders a side, {BOOK_FILLS} fills in the placement that crosses them, taker fee {TAKER_BPS} bps, at the maker’s price. It is on devnet. USDC, USDT, and EURC are the mints it was built for. This desk does not have the instruction layout, so it will not ask Phantom to place one.
      </p>
      <p className="mt-2 break-all font-mono text-[11px] text-white/35">{BOOK_PROGRAM}</p>
    </section>
  );
}
