import { useEffect, useState } from "react";
import { greenDotPickup } from "@/lib/green-dot";
import { paycheckCounter, type PaycheckCounter } from "@/lib/paycheck";

const RIA = "https://www.riamoneytransfer.com/en-us/services/";

export function CounterCash() {
  const [counter, setCounter] = useState<PaycheckCounter | null>(null);
  const [usd, setUsd] = useState("100");
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void paycheckCounter()
      .then((row) => {
        if (live) setCounter(row);
      })
      .catch(() => {
        if (live) setCounter({ verified: false, name: "", hours: "", checks: "", fee: "", limit: "", who: "" });
      });
    return () => {
      live = false;
    };
  }, []);

  function withdraw() {
    const amount = Number(usd);
    if (!(amount > 0)) {
      setErr("Enter the amount.");
      return;
    }
    setBusy(true);
    setErr("");
    setCode("");
    void greenDotPickup({ data: { usd: amount } })
      .then((row) => {
        if (!row.ok) setErr(row.error);
        else setCode(row.code);
      })
      .catch(() => setErr("Green Dot did not answer. No barcode was made."))
      .finally(() => setBusy(false));
  }

  return (
    <div className="space-y-3">
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">Paycheck</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight">Cash my paycheck</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">The counter takes the check and hands over the cash. SendaPay does not collect either.</p>
        {counter?.verified ? (
          <dl className="mt-3 space-y-2 text-sm">
            <Row k="Location" v={counter.name} />
            <Row k="Hours" v={counter.hours} />
            <Row k="Checks" v={counter.checks} />
            <Row k="Fee" v={counter.fee} />
            {counter.limit ? <Row k="Limit" v={counter.limit} /> : null}
            {counter.who ? <Row k="Who cashes it" v={counter.who} /> : null}
          </dl>
        ) : (
          <div className="mt-3 text-sm leading-relaxed text-white/55">
            <p>No counter is verified on this desk. A location, its hours, and its fee are not filled in.</p>
            <p className="mt-2">Ria cashes payroll, business, tax, and some government checks at participating U.S. locations. They ask for a valid ID. The fee depends on the check amount. Whether this station uses Ria is not verified, and Ria’s page does not show a way to cash a Senda balance.</p>
            <a href={RIA} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[#d7e36a]">Ria check cashing</a>
          </div>
        )}
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">Balance</p>
        <h2 className="mt-1 text-xl font-semibold tracking-tight">Withdraw cash</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">This is not the Green Dot deposit. A pickup code exists only after Green Dot returns one. This phone does not subtract the balance, and it does not draw a barcode.</p>
        <div className="mt-3 flex gap-2">
          <input value={usd} onChange={(event) => setUsd(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="h-12 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          <button type="button" disabled={busy} onClick={withdraw} className="h-12 flex-1 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
            {busy ? "Asking Green Dot" : "Ask Green Dot for a pickup code"}
          </button>
        </div>
        {code ? <p className="mt-3 break-all font-mono text-sm">{code}</p> : null}
        {err ? <p className="mt-3 text-sm text-[#ffb4b4]">{err}</p> : null}
      </section>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-white/10 py-2 first:border-t-0">
      <dt className="text-white/40">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}
