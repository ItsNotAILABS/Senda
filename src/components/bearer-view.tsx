import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PayQr } from "@/components/pay-qr";
import { bearUsdc, bearerSol, cashBear, payBear, splitBear } from "@/lib/bear";
import { readBearer, type Bearer } from "@/lib/bear-link";
import { explainPayment } from "@/lib/payment-error";
import { connectPhantom } from "@/lib/phantom";

export function BearerView() {
  const [bearer, setBearer] = useState<Bearer | null>(null);
  const [missing, setMissing] = useState(false);
  const [usd, setUsd] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [to, setTo] = useState("");
  const [part, setPart] = useState("");
  const [child, setChild] = useState("");
  const [busy, setBusy] = useState(false);
  const [pass, setPass] = useState(false);
  const [href, setHref] = useState("");

  function load(opened: Bearer) {
    setUsd(null);
    setSol(null);
    void bearUsdc(opened.address).then(setUsd).catch(() => setUsd(null));
    void bearerSol(opened.address).then(setSol).catch(() => setSol(null));
  }

  useEffect(() => {
    const opened = readBearer(window.location.hash);
    setBearer(opened);
    setMissing(!opened);
    setHref(opened ? window.location.href : "");
    if (opened) load(opened);
  }, []);

  async function payPart() {
    if (!bearer) return;
    setBusy(true);
    try {
      const signature = await payBear({ secret: bearer.secret, to, usd: Number(part) });
      toast.success(`Paid ${part}. ${signature.slice(0, 8)}… The rest stayed in this code.`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function split() {
    if (!bearer) return;
    setBusy(true);
    setChild("");
    try {
      const made = await splitBear({ secret: bearer.secret, usd: Number(part), label: bearer.label });
      setChild(`${window.location.origin}${made.link}`);
      toast.success(`Split. ${made.signature.slice(0, 8)}… Hand the new code. It is not saved.`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    if (!bearer) return;
    setBusy(true);
    try {
      const who = await connectPhantom();
      setTo(who);
      const signature = await cashBear({ secret: bearer.secret, to: who });
      setUsd(0);
      toast.success(`In the wallet. ${signature.slice(0, 8)}…`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function cash() {
    if (!bearer) return;
    setBusy(true);
    try {
      const signature = await cashBear({ secret: bearer.secret, to });
      setUsd(0);
      toast.success(`Sent. ${signature.slice(0, 8)}… No note was written.`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-6 text-center text-white">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate · Alpha</p>
          <h1 className="mt-2 font-display text-3xl">This is not a bearer</h1>
          <p className="mt-2 text-sm text-white/55">The instrument is the code after the hash.</p>
          <a href="/private" className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Open SENDAPrivate</a>
        </div>
      </main>
    );
  }
  if (!bearer) return <main className="min-h-dvh bg-[#07080c]" />;

  const qr = href ? <PayQr value={href} /> : null;

  if (pass) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-4 text-center text-white">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate</p>
          <h1 className="mt-2 font-display text-4xl">{bearer.label || "Bearer"}</h1>
          <p className="mt-2 text-sm text-white/55">Hand this over. That is the payment. Solana is not told.</p>
          <div className="mt-6 flex justify-center">{qr}</div>
          <button type="button" onClick={() => setPass(false)} className="mt-6 h-11 rounded-full border border-white/15 px-4 text-sm">Back to the instrument</button>
        </div>
      </main>
    );
  }

  const canSend = sol != null && sol > 0.0001;

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-8 text-white">
      <article className="mx-auto max-w-md">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate · Alpha</p>
        <h1 className="mt-2 font-display text-5xl tracking-tight">{bearer.label || "Bearer"}</h1>
        <p className="mt-3 font-mono text-4xl">{usd == null ? "…" : `$${usd.toFixed(2)}`}</p>
        <p className="mt-1 text-sm text-white/45">{sol == null ? "Reading the fee…" : canSend ? `${sol.toFixed(4)} SOL in the code, enough to send.` : "No SOL left in the code. It cannot pay a send until someone puts a fee in."}</p>
        <p className="mt-4 text-sm leading-relaxed text-white/55">You hold this because you have the code. Passing the whole code does not touch Solana. Paying part, splitting a new code, and sending it all do. None of those carries a note. The chain can see an amount and two addresses. It cannot see this name. The wallet that first funded this code is still on that earlier transaction.</p>
        <div className="mt-6">{qr}</div>
        <p className="mt-3 break-all font-mono text-[11px] text-white/35">{bearer.address}</p>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => setPass(true)} className="h-11 flex-1 rounded-full bg-white text-sm font-semibold text-black">Pass it</button>
          <button type="button" onClick={() => load(bearer)} className="h-11 rounded-full border border-white/15 px-4 text-sm">Refresh</button>
        </div>
        <label className="mt-8 block text-xs text-white/45">An amount to pay, or to split off</label>
        <input value={part} onChange={(event) => setPart(event.target.value)} inputMode="decimal" placeholder="5.00" className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
        <label className="mt-3 block text-xs text-white/45">A wallet, if you are paying one</label>
        <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Solana address" spellCheck={false} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
        <div className="mt-3 grid gap-2">
          <button type="button" disabled={busy || !canSend} onClick={() => void redeem()} className="h-12 rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">{busy ? "Working" : "Redeem into this wallet"}</button>
          <button type="button" disabled={busy || !canSend} onClick={() => void payPart()} className="h-12 rounded-full border border-white/15 text-sm">{busy ? "Working" : "Pay this much to the address above"}</button>
          <button type="button" disabled={busy || !canSend} onClick={() => void split()} className="h-12 rounded-full border border-white/15 text-sm">{busy ? "Working" : "Split this much into a new code"}</button>
          <button type="button" disabled={busy || !canSend} onClick={() => void cash()} className="h-12 rounded-full border border-white/15 text-sm">{busy ? "Working" : "Send all of it"}</button>
        </div>
        {child ? (
          <div className="mt-4 rounded-2xl border border-white/10 p-3">
            <p className="text-sm text-white/70">The new code. Hand it. This page does not keep it.</p>
            <div className="mt-3"><PayQr value={child} /></div>
            <p className="mt-2 break-all font-mono text-[11px] text-white/50">{child}</p>
          </div>
        ) : null}
      </article>
    </main>
  );
}
