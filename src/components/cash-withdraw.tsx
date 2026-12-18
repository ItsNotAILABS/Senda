import { useEffect, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { toast } from "sonner";
import { CashPickup } from "@/components/cash-pickup";
import { connectPhantom } from "@/lib/phantom";
import { USDPT } from "@/lib/usdpt";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const STABLECARD = "https://www.westernunion.com/global/en/digital-assets-stablecard.html";

/** Withdraw on the card. MoneyGram is the live cash door. Western Union’s mint is live. Their counter code is not. */
export function CashWithdraw({ owner, onClose }: { owner: string; onClose: () => void }) {
  const [door, setDoor] = useState<"pick" | "moneygram" | "western">("pick");
  const [usd, setUsd] = useState("20");
  const [busy, setBusy] = useState(false);
  const [quote, setQuote] = useState("");
  const [canSign, setCanSign] = useState(false);

  useEffect(() => {
    if (door !== "western") return;
    const n = Number(usd);
    if (!(n >= 1)) {
      setQuote("Western Union’s dollar starts at $1 on this card.");
      setCanSign(false);
      return;
    }
    let stop = false;
    setCanSign(false);
    setQuote("Asking Jupiter, Raydium, and DFlow. Ultra is asked when the wallet signs.");
    const amount = Math.round(n * 1_000_000);
    const id = window.setTimeout(() => {
      void (async () => {
        try {
          const [{ quoteRoute }, { dflowExact }, { raydiumSwap }] = await Promise.all([
            import("@/lib/jup-sign"),
            import("@/lib/dflow"),
            import("@/lib/raydium"),
          ]);
          const [jup, flow, ray] = await Promise.all([
            quoteRoute({ inputMint: USDC, outputMint: USDPT, amountRaw: amount, outDecimals: 6 }).then(
              (row) => ({ name: row.route || "Jupiter", out: Number(row.outAmount) }),
              () => null,
            ),
            dflowExact({ data: { inputMint: USDC, outputMint: USDPT, amount } })
              .then((row) =>
                row.ok && Number(row.outAmount) > 0 ? { name: row.venue?.startsWith("DFlow") ? row.venue : `DFlow · ${row.venue || "DFlow"}`, out: Number(row.outAmount) } : null,
              )
              .catch(() => null),
            raydiumSwap({ data: { inputMint: USDC, outputMint: USDPT, amount } })
              .then((row) => (row.ok && Number(row.outAmount) > 0 ? { name: row.venue || "Raydium", out: Number(row.outAmount) } : null))
              .catch(() => null),
          ]);
          if (stop) return;
          const rows = [jup, flow, ray].filter((row): row is { name: string; out: number } => Boolean(row && row.out > 0));
          rows.sort((a, b) => b.out - a.out);
          const best = rows[0];
          if (!best) {
            setCanSign(false);
            setQuote("Jupiter, Raydium, and DFlow returned nothing. Nothing will be signed.");
            return;
          }
          const shown = (best.out / 1_000_000).toFixed(2);
          const rest = rows.slice(1).map((row) => row.name).join(", ");
          setCanSign(true);
          setQuote(
            `${best.name} returns ${shown} USDPT.${rest ? ` Also asked: ${rest}.` : ""} The wallet signs whichever returns the most, including Ultra. A convert is free. A store does not pay this out.`,
          );
        } catch (error) {
          if (stop) return;
          setCanSign(false);
          setQuote(error instanceof Error ? error.message : "No venue quoted USDPT. Nothing will be signed.");
        }
      })();
    }, 280);
    return () => {
      stop = true;
      window.clearTimeout(id);
    };
  }, [door, usd]);

  async function swapUsdpt() {
    const n = Number(usd);
    if (!(n >= 1)) {
      toast.error("Western Union’s dollar starts at $1 on this card.");
      return;
    }
    setBusy(true);
    try {
      const who = owner || (await connectPhantom());
      const { signRoute } = await import("@/lib/jup-sign");
      const done = await signRoute({
        owner: who,
        inputMint: USDC,
        outputMint: USDPT,
        amountRaw: Math.round(n * 1_000_000),
        outDecimals: 6,
        usd: n,
        symbol: "USDPT",
        paidSymbol: "USDC",
        recvSymbol: "USDPT",
        asSwap: true,
      });
      toast.success(`USDPT is in this wallet. ${done.signature.slice(0, 8)}… A store does not pay this out.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "USDPT did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Withdraw"
        className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] border border-white/10 bg-[#0c0e14] px-4 pt-3 pb-8 shadow-[0_-24px_80px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />
        <div className="grid grid-cols-[44px_1fr_44px] items-center">
          <button type="button" onClick={onClose} aria-label="Close withdraw" className="grid size-11 place-items-center rounded-full text-white/80">
            <X className="size-5" />
          </button>
          <h2 className="text-center text-lg font-semibold">Withdraw</h2>
          <span />
        </div>
        {door === "pick" ? (
          <div className="mt-4 space-y-3">
            <button
              type="button"
              onClick={() => setDoor("moneygram")}
              className="flex w-full items-center gap-3 rounded-2xl border border-[#e6c15a] bg-black/50 px-3 py-3 text-left shadow-[0_0_22px_rgba(230,193,90,0.35)]"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#e10600] text-white">
                <ArrowUpRight className="size-5" strokeWidth={2.4} />
              </span>
              <span>
                <span className="block text-[15px] font-semibold">MoneyGram</span>
                <span className="mt-0.5 block text-sm text-white/65">Send from your wallet, pick up cash in store</span>
              </span>
            </button>
            <button type="button" onClick={() => setDoor("western")} className="flex w-full items-center gap-3 rounded-2xl border border-white/15 bg-black/40 px-3 py-3 text-left">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#ffdd00] text-sm font-black text-black">W</span>
              <span>
                <span className="block text-[15px] font-semibold">Western Union</span>
                <span className="mt-0.5 block text-sm text-white/60">USDPT is live on Solana. This card does not print a pickup code.</span>
              </span>
            </button>
          </div>
        ) : null}
        {door === "moneygram" ? (
          <div className="mt-3">
            <button type="button" onClick={() => setDoor("pick")} className="mb-2 min-h-11 text-sm text-white/60">
              Both doors
            </button>
            <CashPickup />
          </div>
        ) : null}
        {door === "western" ? (
          <div className="mt-3 space-y-3">
            <button type="button" onClick={() => setDoor("pick")} className="min-h-11 text-sm text-white/60">
              Both doors
            </button>
            <p className="text-sm leading-snug text-white/60">
              Anchorage issues USDPT. Jupiter, Ultra, Raydium, and DFlow are asked. The wallet signs the quote that returns the most. A convert is free. Their cash network does not take a code from this card. Stablecard, in 30+ countries, can turn a transfer you already have into USDPT, then a Visa. A counter pays only when Western Union says so.
            </p>
            <a href={STABLECARD} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-sm font-semibold text-[#e6c15a]">
              Stablecard by Western Union
            </a>
            <label className="block text-xs text-white/45">
              USDC into USDPT
              <input value={usd} onChange={(event) => setUsd(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black px-3 font-mono text-sm outline-none" />
            </label>
            <p className="text-sm leading-snug text-white/70">{quote}</p>
            <button type="button" disabled={busy || !canSign} onClick={() => void swapUsdpt()} className="min-h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
              {busy ? "Waiting on the wallet" : "Sign USDPT"}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
