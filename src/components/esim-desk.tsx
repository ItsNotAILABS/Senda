import { useEffect, useState } from "react";
import { toast } from "sonner";
import { esimBalance, esimLookup, esimOrder, esimPlans, esimTopup, TRAVEL, type EsimPlan } from "@/lib/global-rails";
import { readEsims, saveEsim, type HeldEsim } from "@/lib/esim-hold";
import { cn } from "@/lib/utils";

const REGIONS: { name: string; codes: string[] }[] = [
  { name: "Americas", codes: ["MX", "US", "CA", "BR", "CO"] },
  { name: "Europe", codes: ["GB", "ES", "FR", "DE", "IT", "NL", "PT"] },
  { name: "Asia and Pacific", codes: ["JP", "KR", "IN", "PH", "TH", "SG", "AE", "TR", "AU"] },
  { name: "Africa", codes: ["NG", "KE", "ZA"] },
];

function dollars(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function lineStatus(status: string) {
  if (/IN_USE|ACTIVE|ENABLED/i.test(status)) return "Live";
  if (/USED|EXPIRE/i.test(status)) return "Out of data";
  if (/CANCEL|REVOKE/i.test(status)) return "Closed";
  if (status) return "Ready";
  return "Ordered";
}

function Chip() {
  return (
    <span className="grid size-14 place-items-center rounded-2xl border border-[#c6a36a]/50 bg-[#1c1914]">
      <span className="grid grid-cols-4 gap-0.5">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={cn("size-1.5 rounded-[2px]", i % 3 === 0 ? "bg-[#d6ff4a]" : "bg-[#c6a36a]")} />
        ))}
      </span>
    </span>
  );
}

/** The travel line. Plans and orders are ESIMaccess. The wallet does not sign, and the QR stays on this phone. */
export function EsimDesk() {
  const [code, setCode] = useState("MX");
  const [q, setQ] = useState("");
  const [plans, setPlans] = useState<EsimPlan[]>([]);
  const [note, setNote] = useState("Asking for plans…");
  const [reason, setReason] = useState<"key" | "empty" | "down" | "ok" | "">("");
  const [balance, setBalance] = useState("");
  const [held, setHeld] = useState<HeldEsim[]>([]);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState("");
  const [topup, setTopup] = useState("");
  const place = TRAVEL.find((row) => row.code === code) ?? TRAVEL[0];
  const needle = q.trim().toLowerCase();
  const lead = held[0];

  useEffect(() => {
    setHeld(readEsims());
    void esimBalance()
      .then((row) => setBalance(row.ok ? dollars(row.usd) : ""))
      .catch(() => setBalance(""));
  }, []);

  useEffect(() => {
    let live = true;
    setPlans([]);
    setAsk("");
    setNote("Asking for plans…");
    setReason("");
    void esimPlans({ data: { location: code } })
      .then((row) => {
        if (!live) return;
        setPlans(row.plans);
        setReason(row.reason);
        setNote(row.ok ? `${row.plans.length} plans for ${place.name}. Cheapest first.` : row.error);
      })
      .catch((e: unknown) => {
        if (!live) return;
        setReason("down");
        setNote(e instanceof Error ? e.message : "The catalog did not answer.");
      });
    return () => {
      live = false;
    };
  }, [code, place.name]);

  async function buy(plan: EsimPlan) {
    setBusy(plan.code);
    try {
      const placed = await esimOrder({ data: { packageCode: plan.code } });
      if (!placed.ok) throw new Error(placed.error);
      let install = { orderNo: placed.orderNo, iccid: "", qr: "", ac: "", status: "", totalMb: 0, usedMb: 0 };
      for (let i = 0; i < 4; i += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, i === 0 ? 1600 : 2500));
        const look = await esimLookup({ data: { orderNo: placed.orderNo } });
        if (look.ok && look.profile) {
          install = look.profile;
          if (install.qr || install.iccid) break;
        }
      }
      setHeld(
        saveEsim({
          orderNo: install.orderNo,
          code: plan.code,
          name: plan.name,
          usd: plan.usd,
          iccid: install.iccid,
          qr: install.qr,
          ac: install.ac,
          status: install.status,
          at: Date.now(),
          place: code,
          totalMb: install.totalMb || plan.gb * 1024,
          usedMb: install.usedMb,
        }),
      );
      setAsk("");
      toast.success(install.qr ? "The install code is on this phone." : "Ordered. Refresh the line when the code is ready.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The line was not ordered.");
    } finally {
      setBusy("");
    }
  }

  async function addData(plan: EsimPlan, iccid: string) {
    setBusy(plan.code);
    try {
      const placed = await esimTopup({ data: { iccid, packageCode: plan.code } });
      if (!placed.ok) throw new Error(placed.error);
      toast.success("Data was added to that line.");
      setTopup("");
      setAsk("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Data was not added.");
    } finally {
      setBusy("");
    }
  }

  async function refresh(row: HeldEsim) {
    setBusy(row.orderNo);
    try {
      const look = await esimLookup({ data: { orderNo: row.orderNo } });
      if (!look.ok) throw new Error(look.error);
      if (!look.profile) throw new Error("That order has no install code yet.");
      setHeld(
        saveEsim({
          ...row,
          iccid: look.profile.iccid || row.iccid,
          qr: look.profile.qr || row.qr,
          ac: look.profile.ac || row.ac,
          status: look.profile.status || row.status,
          totalMb: look.profile.totalMb || row.totalMb,
          usedMb: look.profile.usedMb || row.usedMb,
        }),
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The line did not refresh.");
    } finally {
      setBusy("");
    }
  }

  function copyCode(value: string) {
    void navigator.clipboard?.writeText(value).then(
      () => toast.success("Install code copied."),
      () => toast.error("Could not copy that code."),
    );
  }

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#101210] p-4 sm:p-5">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <pattern id="esim-mesh" width="26" height="26" patternUnits="userSpaceOnUse">
              <path d="M26 0H0v26" fill="none" stroke="#e7e2d6" strokeOpacity="0.07" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#esim-mesh)" />
          <circle cx="100%" cy="0" r="140" fill="#3d7cff" fillOpacity="0.28" />
          <circle cx="0" cy="100%" r="120" fill="#d6ff4a" fillOpacity="0.1" />
        </svg>
        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] tracking-[0.18em] text-[#c6a36a] uppercase">eSIM</p>
            <p className="font-mono text-[11px] text-[#d6ff4a]">{lead ? lineStatus(lead.status) : "No line"}</p>
          </div>
          <div className="mt-4 flex items-start gap-3">
            <Chip />
            <div className="min-w-0">
              <h1 className="text-[28px] leading-none tracking-tight">{lead ? lead.name : "A line for the trip"}</h1>
              <p className="mt-2 max-w-md text-sm text-white/60">
                {lead
                  ? "This phone keeps the install code. The wallet does not sign it. Settings, Cellular, Add eSIM."
                  : "Pick a country. The price is the catalog’s, not one made here. Ordering spends the line balance."}
              </p>
            </div>
          </div>
          {lead ? <LineCard row={lead} busy={busy === lead.orderNo} onRefresh={() => void refresh(lead)} onCopy={copyCode} onTop={() => setTopup(lead.iccid)} /> : null}
          {balance ? <p className="mt-4 font-mono text-xs text-white/45">Line balance {balance}. An order spends this. Not the wallet.</p> : null}
        </div>
      </section>

      <ol className="grid grid-cols-4 gap-1">
        {["Settings", "Cellular", "Add eSIM", "Scan"].map((step, i) => (
          <li key={step} className="rounded-2xl border border-white/10 bg-[#10131c] px-2 py-3 text-center">
            <p className="font-mono text-[10px] text-[#c6a36a]">0{i + 1}</p>
            <p className="mt-1 text-[11px] font-semibold">{step}</p>
          </li>
        ))}
      </ol>

      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <label className="block text-xs text-white/45">
          Where
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Mexico, Japan, Lagos"
            className="mt-1 min-h-11 w-full rounded-2xl border border-white/10 bg-black/40 px-3 text-sm text-white outline-none"
          />
        </label>
        <div className="mt-4 space-y-3">
          {REGIONS.map((region) => {
            const rows = TRAVEL.filter((row) => region.codes.includes(row.code)).filter(
              (row) => !needle || row.name.toLowerCase().includes(needle) || row.code.toLowerCase().includes(needle),
            );
            if (!rows.length) return null;
            return (
              <div key={region.name}>
                <p className="text-[11px] tracking-[0.16em] text-white/35 uppercase">{region.name}</p>
                <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
                  {rows.map((row) => (
                    <button
                      key={row.code}
                      type="button"
                      onClick={() => setCode(row.code)}
                      className={cn("min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold", code === row.code ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10 text-white/80")}
                    >
                      {row.name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between gap-2 px-1">
          <h2 className="text-lg font-semibold">{place.name}</h2>
          <p className="text-xs text-white/45">{note}</p>
        </div>
        {reason === "key" ? (
          <div className="rounded-[22px] border border-[#c6a36a]/40 bg-[#101210] p-5">
            <p className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">Catalog</p>
            <p className="mt-2 text-sm text-white/70">The line is ready to take orders. The catalog key is not on this server yet, so no price is shown. A blank list is not a plan.</p>
          </div>
        ) : null}
        <ul className="grid gap-2 sm:grid-cols-2">
          {plans.map((plan) => {
            const confirming = ask === plan.code;
            const adding = Boolean(topup);
            return (
              <li key={plan.code} className="flex flex-col rounded-[22px] border border-white/10 bg-[#10131c] p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] tracking-[0.14em] text-[#c6a36a] uppercase">{plan.speed || "Data"}</p>
                  <p className="font-mono text-xs text-white/40">{plan.days > 0 ? `${plan.days} days` : ""}</p>
                </div>
                <p className="mt-2 text-3xl tracking-tight">{plan.gb > 0 ? `${plan.gb} GB` : "Data"}</p>
                <p className="mt-1 text-sm text-white/50">{place.name}</p>
                <p className="mt-3 font-mono text-2xl tabular-nums">{dollars(plan.usd)}</p>
                {plan.retail > plan.usd ? <p className="font-mono text-[11px] text-white/35">Counter {dollars(plan.retail)}. The charge is the first number.</p> : null}
                {confirming ? (
                  <button
                    type="button"
                    disabled={busy !== ""}
                    onClick={() => void (adding ? addData(plan, topup) : buy(plan))}
                    className="mt-4 min-h-11 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40"
                  >
                    {busy === plan.code ? "Working…" : adding ? `Add ${dollars(plan.usd)} to this line` : `Order ${dollars(plan.usd)}`}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={reason === "key" || !(plan.usd > 0)}
                    onClick={() => setAsk(plan.code)}
                    className="mt-4 min-h-11 rounded-full bg-[#3d7cff] text-sm font-semibold text-white disabled:opacity-40"
                  >
                    {adding ? "Add this data" : "Use this plan"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {held.length > 1 ? (
        <section className="space-y-2">
          <p className="px-1 text-[11px] tracking-[0.16em] text-white/35 uppercase">Other lines on this phone</p>
          {held.slice(1).map((row) => (
            <LineCard key={row.orderNo} row={row} busy={busy === row.orderNo} onRefresh={() => void refresh(row)} onCopy={copyCode} onTop={() => row.iccid && setTopup(row.iccid)} />
          ))}
        </section>
      ) : null}
    </div>
  );
}

function LineCard({
  row,
  busy,
  onRefresh,
  onCopy,
  onTop,
}: {
  row: HeldEsim;
  busy: boolean;
  onRefresh: () => void;
  onCopy: (value: string) => void;
  onTop: () => void;
}) {
  const total = row.totalMb || 0;
  const used = row.usedMb || 0;
  const left = total > 0 ? Math.max(0, total - used) : 0;
  const width = total > 0 ? Math.max(4, Math.min(100, (left / total) * 100)) : 0;
  return (
    <article className="mt-4 rounded-[22px] border border-white/10 bg-black/30 p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{row.name}</p>
          <p className="mt-1 font-mono text-[11px] text-white/45">{lineStatus(row.status)}{row.place ? ` · ${row.place}` : ""}</p>
          {row.iccid ? <p className="mt-1 break-all font-mono text-[11px] text-white/70">ICCID {row.iccid}</p> : null}
        </div>
        {row.qr ? <img src={row.qr} alt="" className="size-24 rounded-xl bg-white p-1.5" /> : null}
      </div>
      {total > 0 ? (
        <div className="mt-3">
          <div className="flex justify-between font-mono text-[11px] text-white/50">
            <span>{left >= 1024 ? `${(left / 1024).toFixed(1)} GB left` : `${left.toFixed(0)} MB left`}</span>
            <span>{total >= 1024 ? `${(total / 1024).toFixed(1)} GB` : `${total.toFixed(0)} MB`}</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full bg-[#d6ff4a]" style={{ width: `${width}%` }} />
          </div>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {row.ac ? (
          <button type="button" onClick={() => onCopy(row.ac)} className="min-h-9 rounded-full bg-[#d6ff4a] px-3 text-xs font-semibold text-[#101210]">
            Copy install code
          </button>
        ) : null}
        {row.iccid ? (
          <button type="button" onClick={onTop} className="min-h-9 rounded-full bg-white px-3 text-xs font-semibold text-black">
            Add data
          </button>
        ) : null}
        <button type="button" disabled={busy} onClick={onRefresh} className="min-h-9 rounded-full border border-white/15 px-3 text-xs font-semibold disabled:opacity-40">
          {busy ? "Asking…" : "Refresh"}
        </button>
      </div>
    </article>
  );
}
