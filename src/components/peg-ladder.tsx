import { useEffect, useState } from "react";
import { pegLadder, type PegLadder } from "@/lib/peg-book";

function money(n: number): string {
  if (!(n > 0)) return "—";
  return n >= 10 ? n.toFixed(4) : n.toFixed(6);
}

function gap(price: number, official: number): string {
  if (!(price > 0) || !(official > 0)) return "";
  const bps = ((price - official) / official) * 10_000;
  const sign = bps > 0 ? "+" : "";
  return `${sign}${bps.toFixed(0)} bp`;
}

export function PegLadder({ mint }: { mint: string }) {
  const [book, setBook] = useState<PegLadder | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const pull = () => {
      pegLadder({ data: { mint } })
        .then((next) => {
          if (!live) return;
          setBook(next);
          setError(next ? "" : "");
        })
        .catch((e: unknown) => {
          if (live) setError(e instanceof Error ? e.message : "The size book did not come back.");
        });
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [mint]);

  if (!book && !error) return <p className="px-4 py-3 text-xs text-white/45">Reading buy and sell at size.</p>;
  if (!book) return null;
  return (
    <section className="border-t border-white/10 px-4 py-3">
      <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">Size book</p>
      <p className="mt-1 text-xs text-white/50">{book.note}</p>
      <div className="mt-2 grid grid-cols-4 gap-2 text-[11px] text-white/40">
        <span>Size</span>
        <span className="text-right">Buy</span>
        <span className="text-right">Sell</span>
        <span className="text-right">Vs official</span>
      </div>
      {book.rows.map((row) => (
        <div key={row.usd} className="grid grid-cols-4 gap-2 py-1 font-mono text-sm tabular-nums">
          <span>${row.usd.toLocaleString("en-US")}</span>
          <span className="text-right">{money(row.buy)}</span>
          <span className="text-right">{money(row.sell)}</span>
          <span className="text-right text-white/55">{gap(row.buy || row.sell, book.official)}</span>
        </div>
      ))}
    </section>
  );
}
