import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { usdRates } from "@/lib/fx";

const KEY = "senda.mx.note";

/** One peso quote, once a session. The send underneath is still USDC. */
export function LatamNote() {
  const [open, setOpen] = useState(false);
  const [mxn, setMxn] = useState(0);
  const [brl, setBrl] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined" || window.sessionStorage.getItem(KEY)) return;
    let live = true;
    Promise.all([
      usdRates(),
      fetch("https://api.frankfurter.app/latest?from=USD&to=BRL", { headers: { accept: "application/json" } })
        .then((res) => res.json() as Promise<{ rates?: { BRL?: number } }>)
        .catch(() => null),
    ]).then(([rates, brazil]) => {
      if (!live) return;
      if (rates?.mxn) setMxn(rates.mxn);
      const real = Number(brazil?.rates?.BRL);
      if (real > 0) setBrl(real);
      setOpen(true);
    });
    return () => {
      live = false;
    };
  }, []);

  function close() {
    window.sessionStorage.setItem(KEY, "1");
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div className="fixed inset-x-3 bottom-4 z-40 mx-auto max-w-md rounded-3xl border border-white/10 bg-[#10131c] p-4 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
      <p className="font-mono text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">México · Brasil</p>
      <p className="mt-1 text-lg font-semibold">The peso and the real, on the quote.</p>
      <p className="mt-1 font-mono text-sm tabular-nums text-white/70">
        1 USD · {mxn > 0 ? `${mxn.toFixed(2)} MXN` : "MXN"}
        {brl > 0 ? ` · ${brl.toFixed(2)} BRL` : ""}
      </p>
      <p className="mt-2 text-sm text-white/55">The transfer you sign is USDC on Solana. The local currency is the quote on the desk.</p>
      <div className="mt-3 flex gap-2">
        <Link to="/payments/mexico" onClick={close} className="inline-flex min-h-10 items-center rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black">
          México
        </Link>
        <button type="button" onClick={close} className="min-h-10 rounded-full border border-white/15 px-4 text-sm font-semibold">
          Listo
        </button>
      </div>
    </div>
  );
}
