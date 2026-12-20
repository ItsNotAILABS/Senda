import { useState } from "react";
import { toast } from "sonner";
import { linksMade, openStore, storeHref, type MadeLink } from "@/lib/open-store";
import { explainPayment } from "@/lib/payment-error";
import { STORE_KINDS, type StoreKind } from "@/lib/store-link";

const field = "min-h-12 w-full rounded-2xl border border-white/10 bg-black/40 px-4 text-sm outline-none";

type Draft = { title: string; kind: StoreKind; usd: string };

export function StoreStand() {
  const [name, setName] = useState("");
  const [lines, setLines] = useState<Draft[]>([{ title: "", kind: "product", usd: "25" }]);
  const [shop, setShop] = useState(false);
  const [made, setMade] = useState<MadeLink[]>(() => (typeof window === "undefined" ? [] : linksMade()));
  const [busy, setBusy] = useState(false);

  function setLine(index: number, patch: Partial<Draft>) {
    setLines((rows) => rows.map((row, at) => (at === index ? { ...row, ...patch } : row)));
  }

  async function create() {
    const use = shop ? lines : lines.slice(0, 1);
    setBusy(true);
    try {
      const signature = await openStore({
        name: name.trim(),
        lines: use.map((line, index) => ({ sku: `p${index + 1}`, kind: line.kind, usd: Number(line.usd), title: line.title })),
      });
      setMade(linksMade());
      const href = storeHref(signature);
      toast.success("This thing has its own link. The next one will be a different link.");
      window.open(href, "_blank", "noopener");
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <p className="text-[11px] uppercase tracking-[0.18em] text-white/40">Work</p>
      <h1 className="mt-2 max-w-xl font-display text-4xl leading-[1.02] tracking-[-0.03em] sm:text-5xl">Every thing gets its own link.</h1>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/55">A job, software, a license, a real item, a company thing. You sign it once. That signature is a store, and it is not the store of the next thing you make. Opening the link is the whole shop: the wallet, the price, the payment.</p>
      <div className="mt-6 rounded-[28px] border border-white/10 bg-[#101218] p-4 sm:p-5">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name it" className={field} />
        {lines.slice(0, shop ? lines.length : 1).map((line, index) => (
          <div key={index} className="mt-3 rounded-2xl bg-black/30 p-3">
            <input value={line.title} onChange={(event) => setLine(index, { title: event.target.value })} placeholder={index === 0 ? "What a person is paying for" : "Another thing in this same shop"} className={field} />
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {STORE_KINDS.map((kind) => (
                <button key={kind} type="button" onClick={() => setLine(index, { kind })} className={`h-9 shrink-0 rounded-full px-3 text-sm ${line.kind === kind ? "bg-white text-black" : "bg-white/10"}`}>{kind}</button>
              ))}
            </div>
            <input value={line.usd} onChange={(event) => setLine(index, { usd: event.target.value })} inputMode="decimal" aria-label="Price" className={`${field} mt-2 w-32 font-mono`} />
          </div>
        ))}
        <button type="button" onClick={() => { setShop(true); setLines((rows) => rows.length > 1 ? rows : [...rows, { title: "", kind: "product", usd: "25" }]); }} className="mt-3 text-sm text-white/55">
          {shop ? "These lines share this one shop link" : "Or several things, one shop, still its own link"}
        </button>
        <button type="button" disabled={busy} onClick={() => void create()} className="mt-4 h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Waiting for the wallet" : "Create its link"}
        </button>
      </div>
      <ul className="mt-6 space-y-3">
        {made.length === 0 ? <li className="text-sm text-white/45">Nothing has a link yet. The first thing you sign gets the first store.</li> : null}
        {made.map((row) => {
          const href = storeHref(row.signature);
          return (
            <li key={row.signature} className="rounded-[28px] border border-white/10 p-4">
              <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">{row.kind}</p>
              <p className="mt-1 font-display text-2xl">{row.title}</p>
              <p className="mt-1 font-mono text-sm text-white/55">${row.usd.toFixed(2)} · its own store</p>
              <p className="mt-2 break-all font-mono text-[11px] text-white/35">{href}</p>
              <div className="mt-3 flex gap-2">
                <a href={href} className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Open this store</a>
                <button type="button" onClick={() => void navigator.clipboard.writeText(href)} className="h-10 rounded-full border border-white/15 px-4 text-sm">Copy link</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
