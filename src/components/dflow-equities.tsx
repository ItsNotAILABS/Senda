import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { dflowEquities, type DflowEquity } from "@/lib/dflow";

export function DflowEquities() {
  const [rows, setRows] = useState<DflowEquity[]>([]);
  const [note, setNote] = useState("Asking DFlow.");

  useEffect(() => {
    let on = true;
    dflowEquities()
      .then((row) => {
        if (!on) return;
        if (!row.ok) {
          setNote(row.error);
          setRows([]);
          return;
        }
        setRows(row.rows);
        setNote(row.rows.length ? `${row.rows.length} names. A quote still signs in the wallet. Eligible users outside the restricted list.` : "DFlow returned no names.");
      })
      .catch(() => on && setNote("DFlow did not answer."));
    return () => {
      on = false;
    };
  }, []);

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Tokenized stocks</h2>
        <Link to="/equities" className="text-xs font-semibold text-white/70">Trade</Link>
      </div>
      <p className="mt-2 text-sm text-white/60">{note}</p>
      {rows.length ? (
        <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {rows.slice(0, 12).map((row) => (
            <li key={row.mint} className="rounded-2xl bg-black/30 px-3 py-2">
              <p className="text-sm font-semibold">{row.ticker}</p>
              <p className="text-[11px] text-white/40">{row.provider || "Issuer"}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
