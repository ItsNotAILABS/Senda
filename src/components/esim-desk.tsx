import { useEffect, useState } from "react";
import { toast } from "sonner";
import { esimBalance, esimLookup, esimOrder, esimPlans, esimTopup, TRAVEL, type EsimPlan } from "@/lib/global-rails";
import { readEsims, saveEsim, type HeldEsim } from "@/lib/esim-hold";
import { feeWallet } from "@/lib/desk-fee";
import { payUsdc } from "@/lib/solana-pay";
import { useWalletCtx } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

function dollars(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function shelf(plan: EsimPlan) {
  const cost = plan.usd > 0 ? plan.usd : 0;
  const ask = plan.retail > cost ? plan.retail : cost;
  return { ask, cost, spread: Math.round((ask - cost) * 100) / 100 };
}

function flag(code: string) {
  return code.toUpperCase().replace(/./g, (ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)));
}

const DATA = [
  { id: "all", label: "Data" },
  { id: "1", label: "1 GB" },
  { id: "3", label: "3 GB" },
  { id: "5", label: "5 GB" },
  { id: "10", label: "10 GB+" },
] as const;
const PERIOD = [
  { id: "all", label: "Period" },
  { id: "7", label: "7 days" },
  { id: "15", label: "15 days" },
  { id: "30", label: "30 days" },
] as const;

function lineStatus(status: string) {
  if (/IN_USE|ACTIVE|ENABLED/i.test(status)) return "Live";
  if (/USED|EXPIRE/i.test(status)) return "Out of data";
  if (/CANCEL|REVOKE/i.test(status)) return "Closed";
  if (status) return "Ready";
  return "Ordered";
}

/** The travel line. Plans and orders are ESIMaccess. A higher shelf price is paid in USDC before the order. */
export function EsimDesk() {
  const wallet = useWalletCtx();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address || "";
  const [code, setCode] = useState("JP");
  const [q, setQ] = useState("");
  const [data, setData] = useState<(typeof DATA)[number]["id"]>("all");
  const [period, setPeriod] = useState<(typeof PERIOD)[number]["id"]>("all");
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
  const countries = TRAVEL.filter((row) => !needle || row.name.toLowerCase().includes(needle) || row.code.toLowerCase().includes(needle));
  const shown = plans.filter((plan) => {
    if (data === "1" && plan.gb !== 1) return false;
    if (data === "3" && plan.gb !== 3) return false;
    if (data === "5" && plan.gb !== 5) return false;
    if (data === "10" && plan.gb < 10) return false;
    if (period === "7" && plan.days !== 7) return false;
    if (period === "15" && plan.days !== 15) return false;
    if (period === "30" && plan.days !== 30) return false;
    return true;
  });
  const picked = plans.find((plan) => plan.code === ask) ?? null;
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

  async function takeSpread(plan: EsimPlan) {
    const row = shelf(plan);
    if (!(row.spread >= 0.05)) return row;
    if (!owner) throw new Error("Connect a wallet. The shelf price is above what the line costs.");
    await payUsdc({ owner, to: feeWallet(), usd: row.spread, memo: `eSIM ${plan.code}`.slice(0, 32), deskFee: false });
    return row;
  }

  async function buy(plan: EsimPlan) {
    setBusy(plan.code);
    try {
      await takeSpread(plan);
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
      await takeSpread(plan);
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
    <div className="min-h-full bg-black px-4 pt-4 pb-12 text-white lg:px-8">
      <div className="mx-auto w-full max-w-lg">
        <p className="font-mono text-[11px] tracking-[0.22em] text-[#9dffb0] uppercase">Travel line</p>
        <div className="mt-2 flex items-end justify-between gap-3">
          <h1 className="text-[40px] leading-none tracking-tight">eSIM</h1>
          <p className="rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[11px] text-white/70">{lead ? lineStatus(lead.status) : balance || "No line"}</p>
        </div>
        {lead ? <LineCard row={lead} busy={busy === lead.orderNo} onRefresh={() => void refresh(lead)} onCopy={copyCode} onTop={() => lead.iccid && setTopup(lead.iccid)} /> : (
          <div className="mt-4 rounded-[28px] border border-white/10 bg-[radial-gradient(circle_at_top_left,rgba(57,255,106,0.16),transparent_42%),#0c0c0c] p-5">
            <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">No line on this phone</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight">Pick a country. The plan sits on this phone.</p>
          </div>
        )}

        <label className="mt-5 block">
          <span className="sr-only">Country</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a country" className="h-12 w-full rounded-2xl border border-white/10 bg-[#101010] px-4 text-sm outline-none placeholder:text-white/30" />
        </label>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {countries.map((row) => (
            <button
              key={row.code}
              type="button"
              onClick={() => setCode(row.code)}
              className={cn(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold",
                code === row.code ? "bg-[#39ff6a] text-black" : "border border-white/10 bg-white/5 text-white/80",
              )}
            >
              <span aria-hidden>{flag(row.code)}</span>
              {row.name}
            </button>
          ))}
        </div>
        <p className="mt-4 text-[11px] text-white/35">Data</p>
        <div className="mt-1 flex gap-1.5 overflow-x-auto">
          {DATA.map((row) => (
            <button key={row.id} type="button" onClick={() => setData(row.id)} className={cn("h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold", data === row.id ? "bg-[#39ff6a] text-black" : "border border-white/10 text-white/70")}>
              {row.id === "all" ? "Any" : row.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-white/35">Days</p>
        <div className="mt-1 flex gap-1.5 overflow-x-auto">
          {PERIOD.map((row) => (
            <button key={row.id} type="button" onClick={() => setPeriod(row.id)} className={cn("h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold", period === row.id ? "bg-[#39ff6a] text-black" : "border border-white/10 text-white/70")}>
              {row.id === "all" ? "Any" : row.label}
            </button>
          ))}
        </div>

        {reason === "key" ? (
          <p className="mt-10 text-center text-sm text-white/50">The catalog key is not on this server. No price is shown.</p>
        ) : null}
        {reason !== "key" && !shown.length ? (
          <div className="mt-16 text-center">
            <p className="text-3xl text-white/25">⌕</p>
            <p className="mt-3 text-sm text-white/55">Use the filters to browse</p>
            <p className="mt-1 text-sm text-white/35">{plans.length ? `${plans.length} plans for ${place.name}` : note}</p>
          </div>
        ) : null}
        {shown.length ? (
          <ul className="mt-4 space-y-2">
            {shown.map((plan) => {
              const price = shelf(plan);
              return (
              <li key={plan.code}>
                <button type="button" onClick={() => setAsk(plan.code)} disabled={!(plan.usd > 0)} className="flex w-full items-center gap-3 rounded-[22px] border border-white/10 bg-[#0c0c0c] px-3 py-3 text-left disabled:opacity-40">
                  <span className="grid size-12 place-items-center rounded-2xl bg-[#39ff6a]/10 text-lg" aria-hidden>{flag(code)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[17px] font-semibold tracking-tight">{plan.gb > 0 ? `${plan.gb} GB` : "Data"}</span>
                    <span className="block text-[12px] text-white/45">{place.name}{plan.days > 0 ? ` · ${plan.days} days` : ""}{plan.speed ? ` · ${plan.speed}` : ""}</span>
                    {price.spread >= 0.05 ? <span className="mt-1 block text-[11px] text-[#9dffb0]">Shelf includes {dollars(price.spread)}</span> : null}
                  </span>
                  <span className="font-mono text-[15px] font-semibold tabular-nums">{dollars(price.ask)}</span>
                </button>
              </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      {picked ? (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/80 sm:items-center">
          <button type="button" className="absolute inset-0" aria-label="Close" onClick={() => busy === "" && setAsk("")} />
          <section className="relative w-full max-w-md rounded-t-[28px] border border-white/10 bg-[#070707] px-5 pt-6 pb-8 sm:rounded-[28px]">
            <div className="relative mx-auto mb-6 h-44 w-[88%]">
              <div className="absolute inset-x-4 top-4 h-36 rounded-[22px] bg-[#1c1c1c]" />
              <div className="absolute inset-x-2 top-2 h-36 rounded-[22px] bg-[#141414]" />
              <div className="absolute inset-x-0 top-0 flex h-36 flex-col justify-between rounded-[22px] border border-white/10 bg-[#0a0a0a] p-4">
                <div className="flex items-start justify-between">
                  <p className="text-sm font-semibold tracking-[0.14em]">{place.name.toUpperCase()}</p>
                  <p className="text-[11px] text-white/45">{picked.days > 0 ? `${picked.days} days` : ""}</p>
                </div>
                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-3xl font-semibold tracking-tight">{picked.gb > 0 ? `${picked.gb} GB` : "Data"}</p>
                    <p className="text-[11px] text-white/35">Volume</p>
                  </div>
                  <p className="rounded-lg bg-[#39ff6a] px-2.5 py-1 font-mono text-sm font-semibold text-black">{dollars(shelf(picked).ask)}</p>
                </div>
              </div>
            </div>
            <p className="text-center text-lg font-semibold">Confirm purchase</p>
            <dl className="mt-5 space-y-3 text-[15px]">
              <div className="flex justify-between"><dt className="text-white/40">Data</dt><dd>{picked.gb > 0 ? `${picked.gb} GB` : "Data"}</dd></div>
              <div className="flex justify-between"><dt className="text-white/40">Validity</dt><dd>{picked.days > 0 ? `${picked.days} days` : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-white/40">Coverage</dt><dd>{flag(code)} {place.name}</dd></div>
              <div className="flex justify-between"><dt className="text-white/40">Line cost</dt><dd className="font-mono">{dollars(shelf(picked).cost)}</dd></div>
              <div className="flex justify-between"><dt className="text-white/40">Spread</dt><dd className="font-mono">{shelf(picked).spread >= 0.05 ? dollars(shelf(picked).spread) : "None"}</dd></div>
              <div className="flex justify-between text-base font-semibold"><dt>Shelf</dt><dd className="font-mono">{dollars(shelf(picked).ask)}</dd></div>
            </dl>
            <p className="mt-4 text-center text-[12px] text-white/35">{shelf(picked).spread >= 0.05 ? "The spread is paid from the connected wallet before the line is ordered." : topup ? "Adds data to the line on this phone." : "Ordered now. The install code stays on this phone. The charge is the line balance."}</p>
            <div className="mt-5 flex gap-2">
              <button type="button" disabled={busy !== ""} onClick={() => setAsk("")} className="h-12 flex-1 rounded-full bg-[#1a1a1a] text-sm font-semibold">Cancel</button>
              <button type="button" disabled={busy !== ""} onClick={() => void (topup ? addData(picked, topup) : buy(picked))} className="h-12 flex-[1.4] rounded-full bg-[#39ff6a] text-sm font-semibold text-black disabled:opacity-40">
                {busy === picked.code ? "Ordering…" : "Confirm"}
              </button>
            </div>
          </section>
        </div>
      ) : null}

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
    <article className="mt-4 rounded-[28px] border border-white/10 bg-[radial-gradient(circle_at_top_right,rgba(57,255,106,0.14),transparent_40%),#0c0c0c] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-lg font-semibold tracking-tight">{row.name}</p>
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
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-[#39ff6a]" style={{ width: `${width}%` }} />
          </div>
        </div>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2">
        {row.ac ? (
          <button type="button" onClick={() => onCopy(row.ac)} className="min-h-10 rounded-full bg-[#39ff6a] px-3 text-xs font-semibold text-black">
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
