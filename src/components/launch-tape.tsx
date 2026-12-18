import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { FillButton } from "@/components/fill-button";
import { launched, type Launched } from "@/lib/launched";
import { fillCurveBuy } from "@/lib/launch-market";
import { loadLaunchTape, type LaunchTapeRow } from "@/lib/launch-tape";
import { useWalletCtx } from "@/lib/wallet-context";

/** Other launchpads' tokens, bought on the market they actually use. */
export function LaunchTape() {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [rows, setRows] = useState<LaunchTapeRow[]>([]);
  const [ours, setOurs] = useState<Launched[]>([]);
  const [err, setErr] = useState("");
  const [usd, setUsd] = useState(5);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    setOurs(launched());
    let live = true;
    loadLaunchTape()
      .then((next) => live && setRows(next))
      .catch((error) => live && setErr(error instanceof Error ? error.message : "The launch lists did not answer."));
    return () => {
      live = false;
    };
  }, []);

  async function buyListed(row: LaunchTapeRow) {
    if (!owner) return toast.error("Connect Phantom.");
    if (!row.quoteMint) return toast.error("That coin has no quote mint. Nothing was asked.");
    setBusy(row.mint);
    try {
      const sig = await fillCurveBuy({ owner, mint: row.mint, sol: 0.05, symbol: row.symbol, quoteMint: row.quoteMint });
      toast.success(`Bought ${row.symbol}. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The curve buy did not send.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="mt-4 rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Also listed</p>
      <h2 className="mt-1 text-xl font-semibold">Trade what the other pads already launched.</h2>
      <p className="mt-1 text-sm text-white/55">
        A coin still on a curve is bought by asking that curve and Jupiter together. A coin that already graduated, and a Dexscreener listing, is a Jupiter swap. The wallet signs the quote that returns the most.
      </p>
      <div className="mt-3 flex gap-2">
        {[1, 5, 25].map((n) => (
          <button key={n} type="button" onClick={() => setUsd(n)} className={usd === n ? "grid size-11 place-items-center rounded-full bg-white text-sm font-semibold text-black" : "grid size-11 place-items-center rounded-full border border-white/15 text-sm font-semibold"}>
            ${n}
          </button>
        ))}
      </div>
      {err ? <p className="mt-3 text-sm text-[#ff5d73]">{err}</p> : null}
      <ul className="mt-3 divide-y divide-white/10">
        {ours.map((row) => (
          <li key={row.mint} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{row.symbol}</p>
              <p className="text-[11px] text-[#e6c15a]">{row.market === "curve" ? "Curve" : row.kind === "usdc" ? "USDC pool" : "Minted here"}</p>
            </div>
            <p className="text-sm text-white/70">{row.name}</p>
            <p className="mt-1 text-xs text-white/45">Search finds {row.symbol}. The tape buys the curve or the pool, not a quote check.</p>
            <Link to="/invest" search={{ desk: "tape", find: row.mint }} className="mt-2 inline-flex min-h-10 items-center rounded-full bg-white px-4 text-xs font-semibold text-black">
              Open {row.symbol}
            </Link>
          </li>
        ))}
        {rows.map((row) => (
          <li key={row.mint} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold">{row.symbol}</p>
              <p className="text-[11px] text-white/40">{row.venue}{row.live ? ` · ${row.quoteSymbol || "curve"}` : ""}</p>
            </div>
            <p className="text-sm text-white/70">{row.name}</p>
            {row.description ? <p className="mt-1 text-xs leading-relaxed text-white/45">{row.description}</p> : null}
            <div className="mt-2 flex flex-wrap gap-2">
              {row.venue === "Raydium" && row.live && row.quoteMint ? (
                <button type="button" disabled={busy === row.mint} onClick={() => void buyListed(row)} className="inline-flex min-h-10 items-center rounded-full bg-[#d7e36a] px-4 text-xs font-semibold text-black disabled:opacity-40">
                  {busy === row.mint ? "Waiting" : `Buy 0.05 ${row.quoteSymbol || "SOL"}`}
                </button>
              ) : (
                <FillButton mint={row.mint} usd={usd} symbol={row.symbol} label={`Buy $${usd}`} className="min-h-10 rounded-full bg-[#d7e36a] px-4 text-xs font-semibold text-black" />
              )}
              <a href={row.url} target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-xs text-white/70">
                Their page
              </a>
            </div>
          </li>
        ))}
        {rows.length === 0 && !err ? <li className="py-4 text-sm text-white/45">Reading the other pads.</li> : null}
      </ul>
    </section>
  );
}
