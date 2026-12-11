import { useMemo, useState } from "react";
import { booksFromWork, type SaleAlias } from "@/lib/settled-book";
import type { Gig } from "@/lib/work-hub";

const KEY = "senda.sale.alias.v1";

function loadAliases(): SaleAlias[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]") as SaleAlias[];
    return Array.isArray(raw) ? raw.filter((row) => row.wallet && row.name) : [];
  } catch {
    return [];
  }
}

export function SettledRead({ rows }: { rows: Gig[] }) {
  const [period, setPeriod] = useState<"day" | "week" | "month">("week");
  const [aliases, setAliases] = useState<SaleAlias[]>(loadAliases);
  const [wallet, setWallet] = useState("");
  const [name, setName] = useState("");
  const book = useMemo(() => booksFromWork(rows, { now: Date.now(), period, aliases }), [rows, period, aliases]);
  const figures = [
    ["Collected", book.collected],
    ["Sales", book.sales],
    ["Discounts", book.discounts],
    ["Gross", book.gross],
  ] as const;

  function saveAlias() {
    const next = [...aliases.filter((row) => row.wallet !== wallet.trim()), { wallet: wallet.trim(), name: name.trim() }].filter((row) => row.wallet && row.name);
    localStorage.setItem(KEY, JSON.stringify(next));
    setAliases(next);
    setName("");
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Derived, not stored</p>
          <h2 className="mt-1 text-lg font-semibold">Settled work</h2>
        </div>
        <div className="flex gap-1">
          {(["day", "week", "month"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setPeriod(id)} className={`h-8 rounded-full px-3 text-xs font-semibold ${period === id ? "bg-white text-black" : "bg-white/10"}`}>{id}</button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-white/55">These four numbers are added up when you open this. Open and claimed jobs are not in them. A paid job with no paying wallet is counted as skipped, not as a customer. A name only groups wallets you linked.</p>
      <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-black/30 px-3 py-2">
            <dt className="text-[11px] text-white/40">{label}</dt>
            <dd className="font-mono text-lg">${value.toFixed(2)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] text-white/40">Read {new Date(book.asOf).toLocaleString()} · skipped {book.skipped} · {book.footprint.payers} payers · {book.footprint.merchants} paid</p>
      {book.customers.length === 0 ? <p className="mt-3 text-sm text-white/50">No settled sale in this {period}.</p> : (
        <ul className="mt-3 space-y-2">
          {book.customers.map((row) => (
            <li key={row.wallets.join()} className="rounded-2xl bg-black/30 px-3 py-2 text-sm">
              <p className="font-semibold">{row.name || `${row.wallets[0]?.slice(0, 4)}…${row.wallets[0]?.slice(-4)}`}</p>
              <p className="mt-1 text-white/55">{row.payments} payment{row.payments === 1 ? "" : "s"} · ${row.spent.toFixed(2)}{row.repeat ? " · repeat" : ""} · {row.items.join(", ")}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex gap-2">
        <input value={wallet} onChange={(event) => setWallet(event.target.value.trim())} placeholder="Wallet" spellCheck={false} className="h-10 min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="h-10 w-28 rounded-full border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <button type="button" onClick={saveAlias} className="h-10 rounded-full bg-white px-3 text-sm font-semibold text-black">Link</button>
      </div>
    </section>
  );
}
