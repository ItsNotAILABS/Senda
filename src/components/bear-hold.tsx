import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PayQr } from "@/components/pay-qr";
import { bearUsdc, cashBear, readBearHash, type Bear } from "@/lib/bear";
import { explainPayment } from "@/lib/payment-error";

export function BearHold() {
  const [bear, setBear] = useState<Bear | null>(null);
  const [usd, setUsd] = useState<number | null>(null);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [href, setHref] = useState("");

  useEffect(() => {
    const opened = readBearHash(window.location.hash);
    setBear(opened);
    setHref(opened ? window.location.href : "");
    if (!opened) return;
    let live = true;
    bearUsdc(opened.address)
      .then((n) => live && setUsd(n))
      .catch(() => live && setUsd(null));
    return () => {
      live = false;
    };
  }, []);

  async function cash() {
    if (!bear) return;
    setBusy(true);
    try {
      const signature = await cashBear({ secret: bear.secret, to });
      setUsd(0);
      toast.success(`Sent. ${signature.slice(0, 8)}… No note was written.`);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  if (!bear) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-6 text-center text-white">
        <div>
          <h1 className="font-display text-3xl">This is not a bear</h1>
          <p className="mt-2 text-sm text-white/55">The money is the code after the hash. A link without it is empty.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-8 text-white">
      <article className="mx-auto max-w-md">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Bear</p>
        <h1 className="mt-2 font-display text-5xl tracking-tight">{usd == null ? "…" : `$${usd.toFixed(2)}`}</h1>
        <p className="mt-3 text-sm leading-relaxed text-white/55">You hold this because you have the code. Passing it on is the payment, and that does not touch Solana. Sending the USDC to a wallet is the only chain event from here, and it carries no memo.</p>
        {href ? <div className="mt-6"><PayQr value={href} /></div> : null}
        <p className="mt-3 break-all font-mono text-[11px] text-white/35">{bear.address}</p>
        <label className="mt-6 block text-xs text-white/45">Cash it to a wallet</label>
        <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Solana address" spellCheck={false} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
        <button type="button" disabled={busy} onClick={() => void cash()} className="mt-3 h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">{busy ? "Sending" : "Send it out"}</button>
      </article>
    </main>
  );
}
