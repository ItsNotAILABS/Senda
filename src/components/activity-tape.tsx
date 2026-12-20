import { useEffect, useState } from "react";
import { readActs, type Act } from "@/lib/book";
import { solscanTx } from "@/lib/chain-book";
import { showReceipt } from "@/lib/trade-log";

/** Every Jupiter swap and USDC send, on whichever screen you are on. */
export function ActivityTape() {
  const [rows, setRows] = useState<Act[]>([]);
  useEffect(() => {
    const pull = () => setRows(readActs().slice(0, 8));
    pull();
    window.addEventListener("senda-book", pull);
    return () => window.removeEventListener("senda-book", pull);
  }, []);
  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-subtle">ACTIVITY</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-subtle">Swaps and sends show here after Phantom signs. Tap one to open the receipt.</p>
      ) : (
        <ul className="mt-2 divide-y divide-white/8">
          {rows.map((row) => (
            <li key={row.id} className="py-2">
              <button
                type="button"
                onClick={() =>
                  showReceipt({
                    at: row.ts,
                    symbol: row.title,
                    side: row.kind === "send" ? "send" : "buy",
                    usd: 0,
                    mint: "",
                    signature: row.signature,
                    title: row.title,
                  })
                }
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{row.title}</span>
                  <span className="block truncate text-[11px] text-subtle">{row.detail}</span>
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-[#d6ff4a]">Open receipt</span>
              </button>
              <a href={solscanTx(row.signature)} target="_blank" rel="noreferrer" className="mt-1 block truncate font-mono text-[11px] text-white/70 underline">
                {solscanTx(row.signature)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}