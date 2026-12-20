import { Buffer } from "buffer";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import nacl from "tweetnacl";
import { BearMake } from "@/components/bear-make";
import { PayQr } from "@/components/pay-qr";
import { PrivateRail } from "@/components/private-rail";
import { StoreDca } from "@/components/store-dca";
import { openBearer, bearerLink } from "@/lib/bear-link";
import { connectPhantom } from "@/lib/phantom";
import { payUsdc, usdcPayLink } from "@/lib/solana-pay";
import { payMemo, readStore, type StoreLine, type StoreRecord } from "@/lib/store-link";
import { statement } from "@/lib/ticket-book";
import { ticketPay } from "@/lib/ticket-fns";

export function StoreFront({ id }: { id: string }) {
  const [store, setStore] = useState<StoreRecord | null>(null);
  const [payee, setPayee] = useState("");
  const [picked, setPicked] = useState("");
  const [miss, setMiss] = useState("Reading the store.");
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState("");
  const [bearCode, setBearCode] = useState("");

  useEffect(() => {
    let live = true;
    readStore(id)
      .then((row) => {
        if (!live) return;
        setStore(row.store);
        setPayee(row.payee);
        setPicked(row.store.lines[0]?.sku || "");
        setMiss("");
      })
      .catch((error: unknown) => live && setMiss(error instanceof Error ? error.message : "That store did not load."));
    return () => {
      live = false;
    };
  }, [id]);

  const line = store?.lines.find((row) => row.sku === picked) || store?.lines[0];

  async function pay(row: StoreLine) {
    setBusy(true);
    try {
      const owner = await connectPhantom();
      const done = await payUsdc({ owner, to: payee, usd: row.usd, memo: payMemo(id, row.sku) });
      setPaid(done.signature);
      toast.success(`Paid. ${done.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Not signed.");
    } finally {
      setBusy(false);
    }
  }

  async function payTicket(row: StoreLine) {
    const opened = openBearer(bearCode);
    if (!opened) {
      toast.error("That is not a SENDAPrivate bearer.");
      return;
    }
    const cents = Math.round(row.usd * 100);
    const at = Date.now();
    const sig = Buffer.from(nacl.sign.detached(new TextEncoder().encode(statement(opened.address, payee, cents, at)), opened.secret)).toString("base64");
    const done = await ticketPay({ data: { ticket: opened.address, receiver: payee, cents, at, sig } });
    if (!done.ok) {
      toast.error(done.error);
      return;
    }
    toast.success("Recorded. No Solana transaction. The house can see this ticket, this store, the amount, and the time.");
  }

  if (!store || !line) {
    return <main className="mx-auto max-w-3xl px-4 py-10 text-sm text-white/60">{miss}</main>;
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-[minmax(0,1fr)_280px]">
      <article>
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">{store.name}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{line.title}</h1>
        <p className="mt-2 font-mono text-2xl">${line.usd.toFixed(2)}</p>
        {store.lines.length > 1 ? (
          <ul className="mt-6 max-w-md space-y-2">
            {store.lines.map((row) => (
              <li key={row.sku}>
                <button type="button" onClick={() => setPicked(row.sku)} className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${row.sku === line.sku ? "border-white bg-white/10" : "border-white/10"}`}>
                  <span><span className="block">{row.title}</span><span className="text-[11px] uppercase tracking-wide text-white/40">{row.kind}</span></span>
                  <span className="font-mono">${row.usd.toFixed(2)}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <button type="button" disabled={busy} onClick={() => void pay(line)} className="mt-8 h-14 w-full max-w-md rounded-full bg-[#d7e36a] text-base font-semibold text-black disabled:opacity-40">
          {busy ? "Waiting for the wallet" : `Pay $${line.usd.toFixed(2)}`}
        </button>
        {paid ? (
          <div className="mt-4 max-w-md rounded-2xl border border-white/10 p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Paid</p>
            <p className="mt-2 text-sm">{line.title}</p>
            <p className="font-mono text-sm">${line.usd.toFixed(2)} USDC</p>
            <p className="mt-2 break-all font-mono text-[11px] text-white/45">{paid}</p>
          </div>
        ) : null}
        <StoreDca usd={line.usd} />
        <div className="mt-8 max-w-md space-y-4">
          <BearMake usd={line.usd} locked />
          <PrivateRail rail="Store" />
          <form
            className="rounded-[28px] border border-white/10 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const opened = openBearer(bearCode);
              if (!opened) {
                toast.error("That is not a SENDAPrivate bearer.");
                return;
              }
              window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
            }}
          >
            <p className="text-sm text-white/55">The ticket is the money. Paying this store with it records the ticket, the store, the amount, and the time. It does not send a transaction. A later cash-out pays that recorded amount first, so the same principal cannot be spent twice.</p>
            <input value={bearCode} onChange={(event) => setBearCode(event.target.value)} placeholder="Paste the bearer" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => void payTicket(line)} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Pay with the ticket</button>
              <button type="submit" className="h-11 rounded-full border border-white/15 px-4 text-sm">Open it</button>
            </div>
            <p className="mt-3 text-xs text-white/40">The house can see that record. A blind note is the rail the house cannot link. This is not that rail.</p>
          </form>
        </div>
      </article>
      <aside className="rounded-[28px] border border-white/10 p-4">
        <p className="text-sm text-white/55">Scan to pay this, and only this.</p>
        <div className="mt-4">
          <PayQr value={usdcPayLink(payee, line.usd, payMemo(id, line.sku))} />
        </div>
        <p className="mt-3 break-all font-mono text-[11px] text-white/35">{payee}</p>
      </aside>
    </main>
  );
}
