import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { buildPicture, type Picture } from "@/lib/money-picture";
import { meteoraBoard, type MeteoraBoard } from "@/lib/meteora-liq";
import { readChain } from "@/lib/phantom";
import { setSpendCap, spendCap } from "@/lib/spend-cap";
import { listTrades, onTrades, type TradeFill } from "@/lib/trade-log";
import { loadTape, type TapeRow } from "@/lib/universe";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

export const Route = createFileRoute("/finance")({
  component: Page,
});

function usd(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n >= 1000 ? 0 : 2 });
}

function Page() {
  return (
    <AppShell>
      <Finance />
    </AppShell>
  );
}

function Finance() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [picture, setPicture] = useState<Picture | null>(null);
  const [tape, setTape] = useState<TapeRow[]>([]);
  const [pools, setPools] = useState<MeteoraBoard | { ok: false; reason: string } | null>(null);
  const [fills, setFills] = useState<TradeFill[]>([]);
  const [cap, setCap] = useState(100);
  const [fault, setFault] = useState("");

  useEffect(() => {
    setCap(spendCap());
    const onCap = () => setCap(spendCap());
    window.addEventListener("senda-cap", onCap);
    const pull = () => setFills(listTrades());
    pull();
    const stop = onTrades(pull);
    return () => {
      window.removeEventListener("senda-cap", onCap);
      stop();
    };
  }, []);

  useEffect(() => {
    let live = true;
    void loadTape()
      .then((rows) => {
        if (live) setTape(rows);
      })
      .catch(() => {
        if (live) setFault("Prices did not come back.");
      });
    void meteoraBoard()
      .then((board) => {
        if (live) setPools(board);
      })
      .catch(() => {
        if (live) setPools({ ok: false, reason: "Meteora did not answer." });
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!owner) {
      setPicture(null);
      return;
    }
    let live = true;
    void readChain(owner)
      .then((book) => {
        if (!live) return;
        setPicture(buildPicture({ owner, sol: book.sol, tokens: book.tokens, tape, cash: 0, house: null }));
      })
      .catch(() => {
        if (live) setFault("This wallet could not be read.");
      });
    return () => {
      live = false;
    };
  }, [owner, tape]);

  const lines = [...(picture?.lines ?? [])].sort((a, b) => b.usd - a.usd).slice(0, 8);
  const bag = (picture?.total ?? 0) || lines.reduce((sum, row) => sum + row.usd, 0) + (picture?.usdc ?? 0) + (picture?.solUsd ?? 0);
  const movers = [...tape].sort((a, b) => b.change - a.change);
  const buys = fills.filter((row) => row.side === "buy").reduce((sum, row) => sum + row.usd, 0);
  const sells = fills.filter((row) => row.side === "sell").reduce((sum, row) => sum + row.usd, 0);
  const sends = fills.filter((row) => row.side === "send").reduce((sum, row) => sum + row.usd, 0);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 py-4">
      <div>
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Finance</p>
        <h1 className="mt-1 text-3xl tracking-tight">Account, book, and pools</h1>
        <p className="mt-2 text-sm text-white/50">The wallet is the account. The tape is the market. The pools are Meteora’s, not a balance Senda holds.</p>
      </div>
      {fault ? <p className="text-sm text-down">{fault}</p> : null}

      <section className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Account</p>
        {owner ? (
          <>
            <p className="mt-2 font-mono text-3xl tabular-nums">{usd(bag)}</p>
            <p className="mt-1 font-mono text-[11px] text-white/40">{owner.slice(0, 4)}…{owner.slice(-4)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-black/30 px-3 py-3">
                <p className="text-[10px] tracking-[0.14em] text-white/35 uppercase">USDC</p>
                <p className="mt-1 font-mono text-lg tabular-nums">{usd(picture?.usdc ?? 0)}</p>
              </div>
              <div className="rounded-2xl bg-black/30 px-3 py-3">
                <p className="text-[10px] tracking-[0.14em] text-white/35 uppercase">SOL</p>
                <p className="mt-1 font-mono text-lg tabular-nums">{(picture?.sol ?? 0).toLocaleString("en-US", { maximumFractionDigits: 4 })}</p>
                <p className="text-[11px] text-white/40">{usd(picture?.solUsd ?? 0)}</p>
              </div>
            </div>
          </>
        ) : (
          <p className="mt-2 text-sm text-white/50">Connect a wallet. The account numbers come from that address.</p>
        )}
      </section>

      <section className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Portfolio</p>
        {lines.length === 0 ? (
          <p className="mt-2 text-sm text-white/50">{owner ? "No priced token on this address yet." : "Nothing to split until a wallet is connected."}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {lines.map((row) => {
              const width = bag > 0 ? Math.max(4, Math.round((row.usd / bag) * 100)) : 4;
              return (
                <li key={row.mint}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold">{row.symbol}</span>
                    <span className="font-mono tabular-nums">{usd(row.usd)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[#d6ff3a]" style={{ width: `${width}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Personal</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div>
            <p className="text-[10px] text-white/35 uppercase">Bought</p>
            <p className="mt-1 font-mono text-sm tabular-nums">{usd(buys)}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/35 uppercase">Sold</p>
            <p className="mt-1 font-mono text-sm tabular-nums">{usd(sells)}</p>
          </div>
          <div>
            <p className="text-[10px] text-white/35 uppercase">Sent</p>
            <p className="mt-1 font-mono text-sm tabular-nums">{usd(sends)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-white/55">One send may move up to ${cap.toLocaleString("en-US")}.</p>
        <div className="mt-2 flex gap-2">
          {[100, 500, 2000].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCap(setSpendCap(n))}
              className="min-h-10 flex-1 rounded-full border border-white/10 text-sm"
            >
              ${n.toLocaleString("en-US")}
            </button>
          ))}
        </div>
      </section>

      <section className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Tokens</p>
        {movers.length === 0 ? (
          <p className="mt-2 text-sm text-white/50">The tape is still loading.</p>
        ) : (
          <ul className="mt-2">
            {movers.slice(0, 5).map((row) => (
              <li key={row.mint} className="flex items-baseline justify-between gap-3 border-t border-white/8 py-2 text-sm first:border-0">
                <span className="font-semibold">{row.symbol}</span>
                <span className="font-mono text-up tabular-nums">+{row.change.toFixed(1)}%</span>
              </li>
            ))}
            {movers.slice(-3).reverse().map((row) => (
              <li key={`down-${row.mint}`} className="flex items-baseline justify-between gap-3 border-t border-white/8 py-2 text-sm">
                <span className="font-semibold">{row.symbol}</span>
                <span className="font-mono text-down tabular-nums">{row.change.toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="glass-dark rounded-[22px] p-4">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Pools</p>
        <p className="mt-1 text-[11px] text-white/40">Meteora DLMM, deepest first. This is depth, not a deposit.</p>
        {!pools ? (
          <p className="mt-2 text-sm text-white/50">Reading pools.</p>
        ) : pools.ok ? (
          <ul className="mt-2">
            {pools.rows.map((row) => (
              <li key={row.address} className="border-t border-white/8 py-2 first:border-0">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-semibold">{row.name}</span>
                  <span className="font-mono tabular-nums">{usd(row.tvl)}</span>
                </div>
                <p className="text-[11px] text-white/40">24h {usd(row.volume24h)} · fee {row.fee.toFixed(2)}%</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-white/50">{pools.reason}</p>
        )}
      </section>
    </div>
  );
}
