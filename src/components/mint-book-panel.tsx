import { useEffect, useState } from "react";
import { findLease, mintBookStatus, type LeaseHit } from "@/lib/mint-book/lease.functions";
import { leaseReason } from "@/lib/mint-book/gates";
import { tokenListIcon } from "@/lib/face-book";

export function MintBookPanel() {
  const [note, setNote] = useState("Measuring the lease");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<LeaseHit[]>([]);

  useEffect(() => {
    let live = true;
    mintBookStatus()
      .then((book) => {
        if (!live) return;
        const lists = Object.entries(book.sources)
          .map(([name, count]) => `${name} ${count.toLocaleString("en-US")}`)
          .join(" · ");
        setNote(
          book.admitted
            ? `${book.admitted.toLocaleString("en-US")} admitted · ${book.proposed.toLocaleString("en-US")} proposed${lists ? ` · ${lists}` : ""}`
            : "The lease has not been measured yet",
        );
      })
      .catch(() => live && setNote("The lease did not come back"));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const needle = q.trim();
    if (needle.length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      findLease({ data: { q: needle } })
        .then((rows) => live && setHits(rows))
        .catch(() => live && setHits([]));
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [q]);

  return (
    <section className="glass rounded-[24px] p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold">Mint lease</h2>
        <p className="truncate text-[11px] text-white/45">{note}</p>
      </div>
      <input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder="Symbol or mint"
        className="mt-2 min-h-11 w-full rounded-full bg-black/30 px-4 text-sm outline-none"
      />
      {hits.length ? (
        <ul className="mt-2">
          {hits.map((row) => (
            <li key={row.mint} className="flex items-center gap-3 border-t border-white/10 py-2 first:border-t-0">
              <img src={tokenListIcon(row.mint)} alt="" width={28} height={28} className="size-7 rounded-full bg-white/10 object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{row.symbol}</span>
                <span className="block truncate font-mono text-[10px] text-white/40">{row.mint}</span>
              </span>
              <span className="text-right">
                <span className={row.code === 1 ? "gloss-yellow rounded-full px-2 py-0.5 text-[10px] font-semibold" : "text-[10px] text-white/45"}>{leaseReason(row.code)}</span>
                <span className="mt-1 block text-[10px] text-white/35">{row.sources.join(" · ")}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
