import { useEffect, useState } from "react";
import { loadNftFloors, loadNftListings, type NftFloor, type NftListing } from "@/lib/nft-rail";

function sol(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 100) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return n.toLocaleString("en-US", { maximumFractionDigits: n >= 10 ? 1 : 2 });
}

/** Solana NFT floors from Magic Eden. The list is the rail. The buy stays on the marketplace. */
export function NftRail() {
  const [rows, setRows] = useState<NftFloor[] | null>(null);
  const [pick, setPick] = useState("");
  const [asks, setAsks] = useState<NftListing[]>([]);
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    loadNftFloors()
      .then((next) => {
        if (live) setRows(next);
      })
      .catch(() => {
        if (live) setRows([]);
      });
    return () => {
      live = false;
    };
  }, []);

  async function open(symbol: string) {
    setPick(symbol);
    setAsks([]);
    setNote("");
    try {
      const next = await loadNftListings({ data: { symbol } });
      setAsks(next);
      if (!next.length) setNote("No live asks came back.");
    } catch {
      setNote("The book did not answer.");
    }
  }

  const chosen = rows?.find((row) => row.symbol === pick);

  return (
    <div className="p-3">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Solana NFTs</p>
      <h2 className="mt-1 text-2xl tracking-tight">Floors</h2>
      <p className="mt-1 text-xs leading-relaxed text-white/45">Magic Eden, live. Tensor still asks for a key before it will list. A buy signs on the marketplace. Senda does not hold the piece.</p>
      {rows === null ? <p className="mt-6 text-sm text-white/45">Reading floors.</p> : null}
      {rows && rows.length === 0 ? <p className="mt-6 text-sm text-white/45">The floor book did not answer.</p> : null}
      <ul className="mt-4 space-y-2">
        {(rows ?? []).map((row) => (
          <li key={row.symbol}>
            <button type="button" onClick={() => void open(row.symbol)} className="flex min-h-16 w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0c0e0b] px-3 text-left">
              <span>
                <span className="block text-sm font-semibold">{row.name}</span>
                <span className="block text-[11px] text-white/40">{row.listed.toLocaleString("en-US")} listed</span>
              </span>
              <span className="text-right">
                <span className="block font-mono text-sm tabular-nums">{sol(row.floor)} SOL</span>
                <span className="block text-[11px] text-white/40">{sol(row.week)} SOL · 7d</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {chosen ? (
        <div className="mt-4">
          <p className="text-sm font-semibold">{chosen.name}</p>
          {note ? <p className="mt-1 text-xs text-white/45">{note}</p> : null}
          <ul className="mt-2 space-y-2">
            {asks.map((ask) => (
              <li key={ask.mint} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/40 px-3 py-2">
                {ask.image ? <img src={ask.image} alt="" className="size-10 rounded-lg object-cover" /> : <span className="size-10 rounded-lg bg-white/10" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-xs text-white/70">{ask.mint.slice(0, 4)}…{ask.mint.slice(-4)}</span>
                  <a className="text-[11px] text-[#d7e36a]" href={`https://magiceden.io/item-details/${ask.mint}`} target="_blank" rel="noreferrer">Open on Magic Eden</a>
                </span>
                <span className="font-mono text-sm tabular-nums">{sol(ask.price)} SOL</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
