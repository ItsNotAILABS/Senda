import { useEffect, useMemo, useState } from "react";
import { bridgeCatalog, type BridgeCatalog } from "@/lib/bridge-book";
import { SwapDesk } from "@/components/swap-desk";
import { MoveWidget } from "@/components/move-widget";
import { CctpLane } from "@/components/cctp-lane";
import { BridgeMechanics } from "@/components/bridge-mechanics";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const EMPTY: BridgeCatalog = { bridges: [], chains: [], protocols: [], missed: [] };

export function BridgeDesk() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [book, setBook] = useState<BridgeCatalog>(EMPTY);
  const [tab, setTab] = useState<"bridges" | "networks" | "protocols">("bridges");
  const [q, setQ] = useState("");
  const [note, setNote] = useState("Reading the live catalogs.");

  useEffect(() => {
    let live = true;
    bridgeCatalog()
      .then((next) => {
        if (!live) return;
        setBook(next);
        setNote(next.missed.length ? `Missing: ${next.missed.join(", ")}.` : "Live catalogs.");
      })
      .catch(() => {
        if (live) setNote("The catalogs did not answer.");
      });
    return () => {
      live = false;
    };
  }, []);

  const needle = q.trim().toLowerCase();
  const bridges = useMemo(() => book.bridges.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.bridges, needle]);
  const chains = useMemo(() => book.chains.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.chains, needle]);
  const protocols = useMemo(() => book.protocols.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.protocols, needle]);

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-5 pb-28 text-white">
      <p className="text-[11px] tracking-[0.18em] text-[#d6ff4a] uppercase">Bridge</p>
      <h1 className="mt-1 text-[2rem] leading-none font-semibold tracking-tight">To and from Solana.</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/50">One place. The wallet signs the order. The other chain settles after.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Count n={book.bridges.length} label="Bridges" />
        <Count n={book.chains.length} label="Networks" />
        <Count n={book.protocols.length} label="Protocols" />
      </div>
      <p className="mt-2 text-[11px] text-white/35">{note}</p>

      <div className="mt-5">
        <SwapDesk />
      </div>
      <details className="mt-3 rounded-2xl border border-white/10 bg-[#0c0e14] px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-white/80">Other lanes</summary>
        <div className="mt-3">
          <MoveWidget owner={owner} />
        </div>
        <div className="mt-3">
          <CctpLane />
        </div>
        <BridgeMechanics />
      </details>

      <div className="mt-6 flex gap-1 rounded-full bg-white/5 p-1">
        {(
          [
            ["bridges", "Bridges"],
            ["networks", "Networks"],
            ["protocols", "Protocols"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`h-10 flex-1 rounded-full text-xs font-semibold ${tab === id ? "bg-white text-black" : "text-white/55"}`}>
            {label}
          </button>
        ))}
      </div>
      <input
        value={q}
        onChange={(event) => setQ(event.target.value)}
        placeholder={tab === "networks" ? "Find a network" : tab === "protocols" ? "Find a protocol" : "Find a bridge"}
        className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/40 px-4 text-sm outline-none"
      />

      {tab === "bridges" ? (
        <ul className="mt-3 overflow-hidden rounded-[28px] border border-white/10 bg-[#0c0e14]">
          {bridges.map((row) => (
            <li key={row.key} className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3 last:border-0">
              <span className="text-sm font-semibold">{row.name}</span>
              {row.signs ? <span className="rounded-full bg-[#d6ff4a] px-2 py-1 text-[10px] font-semibold text-black">Signs</span> : <span className="text-[11px] text-white/35">In the field</span>}
            </li>
          ))}
          {!bridges.length ? <li className="px-4 py-6 text-sm text-white/40">No bridge by that name.</li> : null}
        </ul>
      ) : null}

      {tab === "networks" ? (
        <ul className="mt-3 max-h-[70vh] overflow-y-auto rounded-[28px] border border-white/10 bg-[#0c0e14]">
          {chains.map((row) => (
            <li key={`${row.key}-${row.id}`} className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3 last:border-0">
              <span>
                <span className="block text-sm font-semibold">{row.name}</span>
                <span className="font-mono text-[10px] text-white/35">{row.id || row.key}</span>
              </span>
              {row.signs ? <span className="rounded-full bg-[#d6ff4a] px-2 py-1 text-[10px] font-semibold text-black">Signs</span> : <span className="text-[11px] text-white/35">Routed</span>}
            </li>
          ))}
          {!chains.length ? <li className="px-4 py-6 text-sm text-white/40">No network by that name.</li> : null}
        </ul>
      ) : null}

      {tab === "protocols" ? (
        <ul className="mt-3 max-h-[70vh] overflow-y-auto rounded-[28px] border border-white/10 bg-[#0c0e14]">
          {protocols.map((row) => (
            <li key={`${row.from}-${row.name}`} className="flex items-center justify-between gap-3 border-b border-white/8 px-4 py-3 last:border-0">
              <span className="text-sm font-semibold">{row.name}</span>
              <span className="text-[11px] text-white/35">{row.from}</span>
            </li>
          ))}
          {!protocols.length ? <li className="px-4 py-6 text-sm text-white/40">No protocol by that name.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}

function Count({ n, label }: { n: number; label: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[#0c0e14] px-3 py-3">
      <p className="font-mono text-2xl tabular-nums">{n || "—"}</p>
      <p className="mt-1 text-[10px] tracking-[0.14em] text-white/40 uppercase">{label}</p>
    </div>
  );
}
