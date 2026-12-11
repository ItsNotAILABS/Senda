import { useEffect, useState } from "react";
import { liveSolAddress, pickOwner } from "@/lib/phantom";
import { asSolanaAddress, formatSol, scanExcess, withdrawExcess, type ExcessRent } from "@/lib/rent-scan";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

function solOwner(links: Array<{ kind?: string; address?: string }>): string {
  const live = asSolanaAddress(liveSolAddress());
  if (live) return live;
  const linked = links.find((row) => (row.kind === "phantom" || row.kind === "solana") && row.address)?.address ?? "";
  return asSolanaAddress(linked) || asSolanaAddress(pickOwner(links));
}

/** Spare SOL sitting above the rent floor the chain quotes now. */
export function DockTools() {
  const { w } = useWallet();
  const owner = solOwner(w.links);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ExcessRent[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!owner) {
      setRows(null);
      return;
    }
    let live = true;
    scanExcess(owner)
      .then((next) => {
        if (live) setRows(next);
      })
      .catch((err) => {
        if (!live) return;
        setRows([]);
        setNote(err instanceof Error ? err.message : "The accounts did not load.");
      });
    return () => {
      live = false;
    };
  }, [owner]);

  const excess = (rows ?? []).reduce((sum, row) => sum + row.excess, 0);

  async function reclaim() {
    if (!owner || busy || !rows?.length) return;
    setBusy(true);
    setNote("Phantom has to sign. The tokens stay. The account stays open.");
    try {
      const signature = await withdrawExcess(owner, rows.map((row) => row.pubkey));
      const next = await scanExcess(owner);
      setRows(next);
      setNote(next.length ? `Sent ${signature.slice(0, 8)}…. ${next.length} still above the floor.` : `Sent ${signature.slice(0, 8)}….`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Did not reclaim.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="contents">
        <button type="button" onClick={() => setOpen((on) => !on)} className="glass flex w-16 shrink-0 flex-col items-center justify-center rounded-full text-[10px] font-semibold">
          <span>Spare</span>
          <span className="font-mono text-[9px] text-[#d7e36a]">{rows ? (excess > 0 ? formatSol(excess) : "0") : "…"}</span>
        </button>
      </div>
      {open ? (
        <div className="glass-dark fixed inset-x-3 z-[45] max-h-[46vh] overflow-y-auto rounded-[24px] p-3 bottom-[calc(11.4rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:left-auto lg:right-6 lg:w-[28rem]">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] tracking-[0.14em] text-[#d7e36a] uppercase">Spare</p>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/50">Close</button>
          </div>
          <div>
            <p className="font-mono text-2xl tabular-nums">{excess > 0 ? `${formatSol(excess)} SOL` : "0 SOL"}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/50">
              Token accounts rent for about half what they used to. This reads the floor the chain quotes right now and returns only what sits above it. The tokens stay. The account stays open.
            </p>
              <ul className="mt-3 space-y-1">
                {(rows ?? []).slice(0, 6).map((row) => (
                  <li key={row.pubkey} className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-mono text-white/45">{row.mint.slice(0, 4)}…{row.mint.slice(-4)}</span>
                    <span className="font-mono">{formatSol(row.excess)}</span>
                  </li>
                ))}
              </ul>
              {!owner ? <p className="mt-2 text-xs text-white/45">Connect a Solana wallet first.</p> : null}
              {owner && rows && rows.length === 0 ? <p className="mt-2 text-xs text-white/45">Nothing on these accounts sits above the live floor.</p> : null}
              {note ? <p className="mt-2 text-xs text-white/70">{note}</p> : null}
              <button type="button" disabled={!rows?.length || busy} onClick={() => void reclaim()} className="mt-3 min-h-11 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">
                {busy ? "Waiting for the wallet…" : "Sign reclaim"}
              </button>
            </div>
        </div>
      ) : null}
    </>
  );
}
