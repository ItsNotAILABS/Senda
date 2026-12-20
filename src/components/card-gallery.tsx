import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp } from "lucide-react";
import { CashWithdraw } from "@/components/cash-withdraw";
import { pickOwner } from "@/lib/phantom";
import { useWalletCtx } from "@/lib/wallet-context";

/** Designed card faces for the Pay tabs. Colors are Senda: ink, bone, brass, lime, blue. */
export function CardGallery() {
  const { w } = useWalletCtx();
  const owner = pickOwner(w.links);
  const [cashOut, setCashOut] = useState(false);
  return (
    <section className="space-y-3">
      <div className="relative overflow-hidden rounded-[28px] border border-[#c6a36a]/40 bg-[#101210] p-5 text-[#e7e2d6]">
        <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <pattern id="senda-mesh" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M28 0H0v28" fill="none" stroke="#e7e2d6" strokeOpacity="0.06" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#senda-mesh)" />
          <circle cx="92%" cy="18%" r="90" fill="#3d7cff" fillOpacity="0.28" />
          <circle cx="8%" cy="100%" r="80" fill="#d6ff4a" fillOpacity="0.12" />
        </svg>
        <div className="relative">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[11px] tracking-[0.18em] text-[#c6a36a] uppercase">Senda</p>
              <p className="mt-3 font-display text-3xl tracking-tight">Spend from the wallet</p>
            </div>
            <span className="grid size-10 place-items-center rounded-xl border border-[#c6a36a]/50">
              <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
                <rect x="3" y="6" width="18" height="12" rx="2" fill="none" stroke="#c6a36a" strokeWidth="1.5" />
                <path d="M3 10h18" stroke="#d6ff4a" strokeWidth="1.5" />
              </svg>
            </span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-[#e7e2d6]/60">USDC leaves only when this wallet signs. A store number is a separate card, not this balance.</p>
          <div className="mt-5 flex items-end justify-between">
            <p className="font-mono text-sm tracking-[0.22em] text-[#e7e2d6]/70">···· ···· ····</p>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setCashOut(true)} aria-label="Withdraw" className="grid size-11 place-items-center rounded-full border-2 border-[#e6c15a] text-[#e6c15a] shadow-[0_0_16px_rgba(230,193,90,0.5)]">
                <ArrowUp className="size-5" strokeWidth={2.5} />
              </button>
              <Link to="/cards/pay" className="rounded-full bg-[#d6ff4a] px-4 py-2 text-sm font-semibold text-black">Pay</Link>
            </div>
          </div>
        </div>
      </div>
      {cashOut ? <CashWithdraw owner={owner} onClose={() => setCashOut(false)} /> : null}

      <div className="grid grid-cols-2 gap-3">
        <Link to="/cards/rails" className="overflow-hidden rounded-[24px] bg-[#1a2744]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <rect x="22" y="6" width="28" height="48" rx="6" fill="#0c0c0b" />
              <rect x="28" y="14" width="16" height="10" rx="2" fill="#3d7cff" />
              <rect x="28" y="28" width="16" height="3" rx="1" fill="#d6ff4a" />
              <rect x="8" y="18" width="16" height="28" rx="4" fill="#c6a36a" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">Add to a card</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">Top up a Visa you already hold. You sign the send.</p>
          </div>
        </Link>
        <Link to="/cards/number" className="overflow-hidden rounded-[24px] bg-[#243018]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <rect x="10" y="16" width="44" height="28" rx="4" fill="#d6ff4a" />
              <rect x="34" y="8" width="32" height="22" rx="4" fill="#0c0c0b" />
              <path d="M40 16h18M40 22h12" stroke="#d6ff4a" strokeWidth="2" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">One charge</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">A number for a single store. Then it dies.</p>
          </div>
        </Link>
        <Link to="/cover/life" className="overflow-hidden rounded-[24px] bg-[#2a2418]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <path d="M16 40c8-16 16-22 24-22s16 6 24 22" fill="none" stroke="#c6a36a" strokeWidth="3" />
              <circle cx="40" cy="22" r="6" fill="#e7e2d6" />
              <path d="M22 46h36" stroke="#d6ff4a" strokeWidth="3" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">Travel</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">Phone, a haul, a trip. Cover you sign.</p>
          </div>
        </Link>
        <Link to="/agents/meter" className="overflow-hidden rounded-[24px] bg-[#241818]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <circle cx="40" cy="32" r="16" fill="none" stroke="#d6ff4a" strokeWidth="3" />
              <path d="M40 22v12l8 4" stroke="#e7e2d6" strokeWidth="2" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">Agent credits</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">x402 on the meter. This wallet signs the USDC.</p>
          </div>
        </Link>
        <Link to="/esim" className="overflow-hidden rounded-[24px] bg-[#14241c]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <rect x="26" y="8" width="28" height="48" rx="6" fill="#0c0c0b" />
              <rect x="32" y="16" width="16" height="12" rx="2" fill="#d6ff4a" />
              <path d="M34 36h12M34 42h8" stroke="#e7e2d6" strokeWidth="2" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">eSIM</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">A real ESIMaccess order. The desk balance pays it.</p>
          </div>
        </Link>
        <Link to="/payments/shop" className="overflow-hidden rounded-[24px] bg-[#1a2430]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <rect x="18" y="22" width="44" height="28" rx="4" fill="#0c0c0b" />
              <path d="M28 22v-6a12 12 0 0 1 24 0v6" fill="none" stroke="#d6ff4a" strokeWidth="3" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">Shop</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">USDC at the counter. You sign.</p>
          </div>
        </Link>
        <Link to="/invest" search={{ desk: "loans" }} className="overflow-hidden rounded-[24px] bg-[#1c2430]">
          <div className="grid h-28 place-items-center">
            <svg viewBox="0 0 80 64" className="h-16 w-20" aria-hidden>
              <rect x="14" y="28" width="12" height="22" fill="#3d7cff" />
              <rect x="34" y="16" width="12" height="34" fill="#d6ff4a" />
              <rect x="54" y="22" width="12" height="28" fill="#c6a36a" />
            </svg>
          </div>
          <div className="bg-[#101210] px-3 py-3">
            <p className="text-sm font-semibold text-[#e7e2d6]">Borrow USDC</p>
            <p className="mt-1 text-xs text-[#e7e2d6]/50">Kamino and the loan desk. You sign.</p>
          </div>
        </Link>
      </div>

      <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#14140f]">
        <div className="grid h-36 place-items-center bg-[#2a2430]">
          <svg viewBox="0 0 160 80" className="h-24 w-40" aria-hidden>
            <rect x="18" y="18" width="124" height="48" rx="10" fill="#101210" />
            <path d="M36 42h28M36 50h18" stroke="#d6ff4a" strokeWidth="3" />
            <circle cx="112" cy="42" r="10" fill="none" stroke="#c6a36a" strokeWidth="2" />
          </svg>
        </div>
        <div className="px-4 py-4">
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold text-[#e7e2d6]">The address is the account</p>
          </div>
          <p className="mt-1 text-sm text-[#e7e2d6]/55">USDC and SOL land in the wallet you connected. A bank account number is not issued on this page.</p>
        </div>
      </div>
    </section>
  );
}
