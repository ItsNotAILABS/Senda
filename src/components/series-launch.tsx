import { useState } from "react";
import { toast } from "sonner";
import { splitSeries } from "@/lib/bear";
import { openBearer } from "@/lib/bear-link";
import { saveSeries } from "@/lib/series-fns";

const SIZES = [1, 5, 10, 20, 50, 100] as const;

export function SeriesLaunch() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [usd, setUsd] = useState(10);
  const [count, setCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [links, setLinks] = useState<{ link: string; address: string }[]>([]);

  async function launch() {
    const opened = openBearer(code);
    if (!opened) {
      toast.error("Paste the funded note. The series is cut from that.");
      return;
    }
    if (name.trim().length < 2) {
      toast.error("Name the series.");
      return;
    }
    setBusy(true);
    try {
      const done = await splitSeries({ secret: opened.secret, usd, count, label: name.trim() });
      await saveSeries({ data: { name: name.trim(), parent: opened.address, tickets: done.tickets.map((row) => row.address), cents: Math.round(usd * 100), signature: done.signature } });
      setLinks(done.tickets.map((row) => ({ ...row, link: `${window.location.origin}${row.link}` })));
      setCode("");
      toast.success(`Cut ${done.tickets.length} tickets. ${done.signature.slice(0, 8)}… Copy them now.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The series was not cut.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-[28px] border border-white/10 p-4">
      <h2 className="font-display text-2xl">Launch a series</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/55">
        One funded note. One signature. Up to eight tickets, each a bearer of the same amount. There is no new mint and no price. The USDC sits in each ticket’s own account. This page does not keep the keys. The funding transaction still shows the note paying the tickets. A blind note is the rail that does not link a serial. This series is not that rail.
      </p>
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Series name" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
      <textarea value={code} onChange={(event) => setCode(event.target.value)} placeholder="Paste the funded note" className="mt-2 h-20 w-full rounded-2xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs outline-none" />
      <div className="mt-3 flex flex-wrap gap-2">
        {SIZES.map((n) => (
          <button key={n} type="button" onClick={() => setUsd(n)} className={`h-9 rounded-full px-3 text-sm ${usd === n ? "bg-white text-black" : "bg-white/10"}`}>${n}</button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-3 text-sm text-white/60">
        Tickets
        <input value={count} onChange={(event) => setCount(Number(event.target.value))} type="number" min={1} max={8} className="h-10 w-16 rounded-xl border border-white/10 bg-black/30 px-2 font-mono outline-none" />
      </label>
      <button type="button" disabled={busy} onClick={() => void launch()} className="mt-3 h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Waiting for the note" : "Cut the series"}</button>
      {links.length ? (
        <ul className="mt-4 space-y-2">
          {links.map((row) => (
            <li key={row.address}>
              <button type="button" onClick={() => void navigator.clipboard.writeText(row.link)} className="w-full break-all rounded-2xl bg-black/30 px-3 py-2 text-left font-mono text-[11px] text-white/70">{row.link}</button>
            </li>
          ))}
          <p className="text-xs text-white/40">Copy each one now. After you leave, only the public addresses remain.</p>
        </ul>
      ) : null}
    </section>
  );
}
