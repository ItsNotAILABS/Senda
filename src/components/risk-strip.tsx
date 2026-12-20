import { useEffect, useState } from "react";
import { gapBps, lmsrCost, lmsrYes, sameMarks, sketchLiq, yesPayout, type MarkRow } from "@/lib/venue-risk";
import { topOfBook, type Top } from "@/lib/top-book";
import { marketDepth } from "@/lib/book-depth";

const LEVS = [2, 5, 10, 20] as const;

function money(n: number): string {
  if (!(n > 0)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n >= 100 ? 2 : 4 });
}

export function RiskStrip({
  symbol,
  book,
  price,
  side,
  spend,
  quote,
  depth,
  rows,
}: {
  symbol: string;
  book: string;
  price: number;
  side: "buy" | "sell";
  spend: number;
  quote: boolean;
  depth: { venue: "poly" | "kalshi"; id: string } | null;
  rows: MarkRow[];
}) {
  const [lev, setLev] = useState<(typeof LEVS)[number]>(5);
  const [top, setTop] = useState<Top | null>(null);
  const [rest, setRest] = useState("");
  const venue = book === "Phoenix" ? "phoenix" : book === "Pacifica" ? "pacifica" : null;
  useEffect(() => {
    if (!venue || !/^[A-Za-z0-9]{1,16}$/.test(symbol)) {
      setTop(null);
      return;
    }
    let live = true;
    void topOfBook({ data: { venue, symbol } })
      .then((row) => { if (live) setTop(row); })
      .catch(() => { if (live) setTop(null); });
    return () => { live = false; };
  }, [venue, symbol]);
  useEffect(() => {
    if (!depth?.id) {
      setRest("");
      return;
    }
    let live = true;
    void marketDepth({ data: depth })
      .then((book) => {
        if (!live) return;
        const bid = book.bids[0];
        const ask = book.asks[0];
        setRest(bid && ask ? `Resting ${Math.round(bid.price * 100)}¢ / ${Math.round(ask.price * 100)}¢` : book.note || "No resting size.");
      })
      .catch(() => { if (live) setRest("The book did not answer."); });
    return () => { live = false; };
  }, [depth?.venue, depth?.id]);
  if (quote) {
    const pay = yesPayout(price, spend);
    return (
      <div className="mt-2 border border-[#2a2e39] bg-[#131722] p-2 text-[10px] leading-snug text-[#b2b5be]">
        <p className="tracking-[0.14em] text-white/40 uppercase">If it resolves</p>
        <p className="mt-1">
          {pay
            ? `$${spend.toFixed(0)} at ${Math.round(price * 100)}¢ is about ${pay.shares.toFixed(1)} yes shares. They pay ${money(pay.pays)} if yes, and $0 if no.`
            : "This price is not a yes probability between 1¢ and 99¢, so there is no payout to sketch."}
        </p>
        <p className="mt-1 text-[#787b86]">
          {book === "Forecast" ? "Forecast is the one this wallet can sign." : "This wallet does not sign this book. The button opens their site."} A new market is not minted here.
          {rest ? ` ${rest}.` : ""}
        </p>
        <p className="mt-2 text-[#d1d4dc]">
          A maker with 100 yes and 100 no opens at {Math.round(lmsrYes(100, 100) * 100)}¢. Selling 10 yes from there costs {money(lmsrCost(100, 100, 10))}. That is a design price, not a listing.
        </p>
      </div>
    );
  }
  const marks = sameMarks(rows, symbol);
  const here = marks.find((row) => row.book === book) ?? { symbol, book, price };
  const liq = sketchLiq(price, lev, side === "sell" ? "short" : "long");
  const room = price > 0 && liq > 0 ? (Math.abs(price - liq) / price) * 100 : 0;
  return (
    <div className="mt-2 border border-[#2a2e39] bg-[#131722] p-2 text-[10px] leading-snug text-[#b2b5be]">
      <p className="tracking-[0.14em] text-white/40 uppercase">Same name, other books</p>
      {marks.length < 2 ? (
        <p className="mt-1 text-[#787b86]">No second mark for {symbol} yet.</p>
      ) : (
        <ul className="mt-1 space-y-0.5">
          {marks.slice(0, 5).map((row) => {
            const bps = gapBps(here.price, row.price);
            return (
              <li key={`${row.book}:${row.symbol}`} className="flex justify-between gap-2 font-mono tabular-nums">
                <span className="text-[#d1d4dc]">{row.book}{row.book === "JupPerps" ? " · signs" : ""}</span>
                <span>
                  {money(row.price)}
                  {bps != null && row.book !== book ? <span className="text-[#787b86]"> {bps >= 0 ? "+" : ""}{bps.toFixed(0)} bp</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {venue ? (
        <p className="mt-2 font-mono tabular-nums text-[#d1d4dc]">
          {top
            ? `Book ${money(top.bid)} / ${money(top.ask)} · ${top.spreadBps.toFixed(1)} bp · bid ${top.bidSize.toFixed(2)} ask ${top.askSize.toFixed(2)}`
            : "Their order book did not answer."}
        </p>
      ) : null}
      <div className="mt-2 flex items-center gap-1">
        {LEVS.map((n) => (
          <button key={n} type="button" onClick={() => setLev(n)} className={lev === n ? "bg-[#2962ff] px-1.5 py-0.5 text-white" : "bg-[#1e222d] px-1.5 py-0.5 text-[#787b86]"}>
            {n}×
          </button>
        ))}
        <span className="text-[#787b86]">not sent</span>
      </div>
      <p className="mt-1">
        {side === "sell" ? "Short" : "Long"} sketch at {lev}× liquidates near {money(liq)}. About {room.toFixed(1)}% of room from this mark.
      </p>
      <p className="mt-1 text-[#787b86]">
        Maintenance in the sketch is 0.5%. It is not the venue’s liquidation. {book === "JupPerps" ? "The perps desk quotes the real one before this wallet signs." : "This ticket does not sign this book."}
      </p>
    </div>
  );
}
