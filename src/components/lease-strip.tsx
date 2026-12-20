import { useEffect, useState } from "react";
import { mintBookStatus } from "@/lib/mint-book/lease.functions";

type Status = {
  measuredAt: string;
  sources: Record<string, number>;
  proposed: number;
  priced: number;
  admitted: number;
};

const ORDER = ["jupiter", "coingecko", "spl", "raydium", "orca"] as const;
const LABEL: Record<(typeof ORDER)[number], string> = {
  jupiter: "Jupiter",
  coingecko: "CoinGecko",
  spl: "SPL",
  raydium: "Raydium",
  orca: "Orca",
};

function n(value: number) {
  return value.toLocaleString("en-US");
}

/** The five lists propose. The lease is what survived the last measure. */
export function LeaseStrip() {
  const [row, setRow] = useState<Status | null>(null);
  useEffect(() => {
    let live = true;
    mintBookStatus()
      .then((status) => {
        if (live) setRow(status);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!row) return null;
  const sources = ORDER.map((id) => `${LABEL[id]} ${n(row.sources[id] || 0)}`).join(" · ");
  return (
    <section className="glass-dark rounded-2xl px-3 py-3">
      <p className="text-[11px] tracking-[0.16em] text-white/45 uppercase">Lease</p>
      <p className="mt-1 text-sm">
        {n(row.proposed)} proposed. {n(row.priced)} still had a price. {n(row.admitted)} passed the buy gate.
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/45">{sources}</p>
      <p className="mt-1 text-[11px] leading-relaxed text-white/35">
        Five lists propose a mint. It is kept once, and the lists that proposed it stay on the row. A live price and sane metadata keep the lease. A $10 buy with impact at or under 10% admits it. The next measure can drop it.
      </p>
    </section>
  );
}
