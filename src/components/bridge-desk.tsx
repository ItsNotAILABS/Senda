import { useEffect, useMemo, useState } from "react";
import { bridgeCatalog, type BridgeCatalog, type CatalogBridge, type CatalogChain, type CatalogProtocol } from "@/lib/bridge-book";
import { BRIDGE } from "@/lib/bridge-swap";
import { SwapDesk } from "@/components/swap-desk";

const EMPTY: BridgeCatalog = { bridges: [], chains: [], protocols: [], missed: [] };
const TRUST: Record<string, string> = {
  solana: "solana",
  ethereum: "ethereum",
  bsc: "smartchain",
  polygon: "polygon",
  arbitrum: "arbitrum",
  optimism: "optimism",
  avalanche: "avalanchec",
  base: "base",
  fantom: "fantom",
  linea: "linea",
  scroll: "scroll",
  zksync: "zksync",
  mantle: "mantle",
  cronos: "cronos",
  gnosis: "xdai",
  moonbeam: "moonbeam",
  celo: "celo",
  aurora: "aurora",
  metis: "metis",
  kava: "kava",
  monad: "monad",
};

function markOf(key: string, logo: string): string {
  if (logo) return logo;
  const folder = TRUST[key];
  return folder ? `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/${folder}/info/logo.png` : "";
}

function Mark({ src, name, size = 64 }: { src: string; name: string; size?: number }) {
  const [dead, setDead] = useState(false);
  if (!src || dead) {
    return (
      <span className="senda-orb font-semibold" style={{ width: size, height: size, fontSize: size * 0.28 }}>
        {name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <span className="senda-orb" style={{ width: size, height: size }}>
      <img src={src} alt="" onError={() => setDead(true)} />
    </span>
  );
}

export function BridgeDesk() {
  const [book, setBook] = useState<BridgeCatalog>(EMPTY);
  const [tab, setTab] = useState<"bridges" | "chain" | "protocols">("chain");
  const [q, setQ] = useState("");
  const [bridge, setBridge] = useState<CatalogBridge | null>(null);
  const [chain, setChain] = useState<CatalogChain | null>(null);
  const [protocol, setProtocol] = useState<CatalogProtocol | null>(null);

  useEffect(() => {
    let live = true;
    bridgeCatalog()
      .then((next) => {
        if (live) setBook(next);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const needle = q.trim().toLowerCase();
  const bridges = useMemo(() => book.bridges.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.bridges, needle]);
  const chains = useMemo(() => book.chains.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.chains, needle]);
  const protocols = useMemo(() => book.protocols.filter((row) => !needle || row.name.toLowerCase().includes(needle)), [book.protocols, needle]);

  const open = bridge || chain || protocol;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-28 text-white lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-start lg:gap-8 lg:px-8">
      <div>
        <div className="flex gap-1 rounded-full bg-white/5 p-1">
          {(
            [
              ["chain", "Chain"],
              ["protocols", "Protocols"],
              ["bridges", "Bridges"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setTab(id); setQ(""); }} className={`h-11 flex-1 rounded-full text-[13px] font-semibold ${tab === id ? "bg-white text-black" : "text-white/55"}`}>
              {label}
            </button>
          ))}
        </div>
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Find"
          className="send-glass mt-3 h-12 w-full rounded-full px-4 text-[16px] outline-none"
        />

        {tab === "chain" ? (
          <div className="mt-4">
            <div className="senda-orb-rail">
              {chains.filter((row) => row.signs).map((row) => (
                <button key={`sign-${row.key}`} type="button" onClick={() => setChain(row)} className="flex w-[7.5rem] flex-col items-center gap-2">
                  <Mark src={markOf(row.key, row.logo)} name={row.name} size={104} />
                  <span className="text-center text-sm font-semibold">{row.name}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 lg:grid-cols-4">
              {chains.filter((row) => !row.signs).map((row) => (
                <button key={`${row.key}-${row.id}`} type="button" onClick={() => setChain(row)} className="flex flex-col items-center gap-1.5">
                  <Mark src={markOf(row.key, row.logo)} name={row.name} size={58} />
                  <span className="line-clamp-2 text-center text-[11px] leading-tight">{row.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {tab === "protocols" ? (
          <div className="mt-4 grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-6 lg:grid-cols-4">
            {protocols.map((row) => (
              <button key={`${row.from}-${row.name}`} type="button" onClick={() => setProtocol(row)} className="flex flex-col items-center gap-1.5">
                <Mark src={row.logo} name={row.name} size={64} />
                <span className="line-clamp-2 text-center text-[11px] leading-tight">{row.name}</span>
              </button>
            ))}
          </div>
        ) : null}

        {tab === "bridges" ? (
          <div className="senda-orb-rail mt-5">
            {bridges.map((row) => (
              <button key={row.key} type="button" onClick={() => setBridge(row)} className="flex w-[8.5rem] flex-col items-center gap-3">
                <Mark src={row.logo} name={row.name} size={112} />
                <span className="text-center text-sm font-semibold">{row.name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className={open ? "fixed inset-0 z-50 overflow-y-auto bg-[#07080d] px-4 pt-4 pb-28 lg:static lg:z-auto lg:overflow-visible lg:rounded-[32px] lg:bg-transparent lg:px-0 lg:pt-0" : "hidden lg:block"}>
        {open ? (
          <header className="mb-3 flex items-center gap-3 lg:mb-4">
            <button
              type="button"
              onClick={() => {
                setBridge(null);
                setChain(null);
                setProtocol(null);
              }}
              className="h-10 rounded-full bg-white/10 px-4 text-sm font-semibold lg:hidden"
            >
              Back
            </button>
            <Mark
              src={bridge ? bridge.logo : chain ? markOf(chain.key, chain.logo) : protocol?.logo || ""}
              name={bridge?.name || chain?.name || protocol?.name || ""}
              size={72}
            />
            <div className="min-w-0">
              <p className="truncate font-display text-2xl">{bridge?.name || chain?.name || protocol?.name}</p>
              <p className="text-[12px] text-white/45">{bridge ? (bridge.signs ? "Signs" : bridge.key) : chain ? (chain.signs ? "Signs" : "Routed") : protocol?.from}</p>
            </div>
          </header>
        ) : null}
        {bridge?.signs || (chain && BRIDGE.some((row) => row.id === chain.key)) || (protocol && /debridge|relay|li\.?fi|mayan|across/i.test(protocol.name)) || !open ? (
          <div className="send-glass overflow-hidden rounded-[28px]">
            <SwapDesk from="solana" to={chain && BRIDGE.some((row) => row.id === chain.key) && chain.key !== "solana" ? chain.key : "base"} />
          </div>
        ) : (
          <div className="grid place-items-center px-6 pt-10">
            <Mark
              src={bridge ? bridge.logo : chain ? markOf(chain.key, chain.logo) : protocol?.logo || ""}
              name={bridge?.name || chain?.name || protocol?.name || ""}
              size={168}
            />
          </div>
        )}
      </div>
    </div>
  );
}
