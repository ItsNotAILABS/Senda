import { useState } from "react";
import { toast } from "sonner";
import { readHistory, readHolders, readNodeFee, readWallet } from "@/lib/node-desk";

type Pane = "holders" | "wallet" | "history" | "fee";

type Holder = { address: string; ui: number; pct: number; sol: number; tag: string };
type HolderBook = {
  symbol: string;
  mint: string;
  holderCount: number;
  listed: number;
  top10Pct: number;
  listedPct: number;
  note: string;
  largest: Holder[];
};
type WalletBook = { address: string; sol: number; solUsd: number; usd: number; unmarked: number; tokens: Array<{ mint: string; ui: number; usd: number }> };
type HistoryBook = { rows: Array<{ signature: string; time: number | null; ok: boolean; feeLamports: number; change: string }> };
type FeeBook = { serviceFeeUsd: number; feeAccount: string; feeWallet: string; note: string; chain: { lamports: number; sol: number; usd: number } };

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

function num(n: number, d = 2): string {
  if (!Number.isFinite(n)) return "—";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: d });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: d });
  if (n > 0) return n.toPrecision(3);
  return "0";
}

function money(n: number): string {
  if (!(n > 0)) return "$0";
  if (n >= 1000) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (n >= 0.01) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(2)}`;
}

function short(s: string): string {
  return s.length < 12 ? s : `${s.slice(0, 4)}…${s.slice(-4)}`;
}

function when(t: number | null): string {
  if (!t) return "—";
  const ms = t > 1e12 ? t : t * 1000;
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

export function NodeBook() {
  const [pane, setPane] = useState<Pane>("holders");
  const [mint, setMint] = useState(JUP);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [holders, setHolders] = useState<HolderBook | null>(null);
  const [wallet, setWallet] = useState<WalletBook | null>(null);
  const [history, setHistory] = useState<HistoryBook | null>(null);
  const [fee, setFee] = useState<FeeBook | null>(null);

  async function pullHolders(next = mint) {
    setBusy(true);
    try {
      const book = await readHolders({ data: { mint: next.trim() } });
      setHolders(book);
      setPane("holders");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Holders did not come back.");
    } finally {
      setBusy(false);
    }
  }

  async function pullWallet(next = address) {
    setBusy(true);
    try {
      const book = await readWallet({ data: { address: next.trim() } });
      setWallet(book);
      setPane("wallet");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The wallet did not come back.");
    } finally {
      setBusy(false);
    }
  }

  async function pullHistory(next = address) {
    setBusy(true);
    try {
      const book = await readHistory({ data: { address: next.trim(), limit: 25 } });
      setHistory(book);
      setPane("history");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "History did not come back.");
    } finally {
      setBusy(false);
    }
  }

  async function pullFee() {
    setBusy(true);
    try {
      setFee(await readNodeFee());
      setPane("fee");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The fee did not come back.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Node</p>
          <h2 className="mt-1 text-2xl tracking-tight">Holders, wallets, history</h2>
          <p className="mt-1 max-w-xl text-sm text-white/45">The same four reads the agents call. This page pulls them. They do not keep a second copy.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          {(["holders", "wallet", "history", "fee"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setPane(id)} className={`min-h-10 rounded-full px-3 text-sm ${pane === id ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>
              {id === "fee" ? "Fee" : id[0].toUpperCase() + id.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {pane === "holders" ? (
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            void pullHolders();
          }}
        >
          <input value={mint} onChange={(event) => setMint(event.target.value.trim())} aria-label="Mint" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          <button type="submit" disabled={busy} className="min-h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">Read holders</button>
        </form>
      ) : null}

      {pane === "wallet" || pane === "history" ? (
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            if (pane === "wallet") void pullWallet();
            else void pullHistory();
          }}
        >
          <input value={address} onChange={(event) => setAddress(event.target.value.trim())} placeholder="Address" aria-label="Address" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          <button type="submit" disabled={busy} className="min-h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">{pane === "wallet" ? "Read wallet" : "Read history"}</button>
        </form>
      ) : null}

      {pane === "fee" && !fee ? (
        <button type="button" onClick={() => void pullFee()} disabled={busy} className="mt-4 min-h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">Read the fee</button>
      ) : null}

      {pane === "holders" && holders ? (
        <div className="mt-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat k="Holders" v={holders.holderCount.toLocaleString("en-US")} />
            <Stat k="On this page" v={holders.listed.toLocaleString("en-US")} />
            <Stat k="Top 10" v={`${holders.top10Pct.toFixed(1)}%`} />
            <Stat k="Listed share" v={`${holders.listedPct.toFixed(1)}%`} />
          </div>
          <p className="mt-3 text-sm text-white/50">{holders.symbol || "Token"} · {short(holders.mint)}. {holders.note}</p>
          <ul className="mt-3 max-h-[28rem] space-y-2 overflow-y-auto">
            {holders.largest.map((row, i) => (
              <li key={row.address} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl bg-white/[0.03] px-3 py-2">
                <span className="w-6 font-mono text-[11px] text-white/35">{i + 1}</span>
                <span className="min-w-0">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-mono text-sm">{short(row.address)}</span>
                    <span className="font-mono text-sm tabular-nums">{row.pct.toFixed(2)}%</span>
                  </span>
                  <span className="mt-1 block h-1 overflow-hidden rounded-full bg-white/10">
                    <span className="block h-full bg-accent" style={{ width: `${Math.max(2, Math.min(100, row.pct))}%` }} />
                  </span>
                  <span className="mt-1 block text-[11px] text-white/40">{num(row.ui, 2)} {row.tag ? `· ${row.tag}` : ""}{row.sol > 0 ? ` · ${num(row.sol, 3)} SOL` : ""}</span>
                </span>
                <button type="button" onClick={() => { setAddress(row.address); void pullWallet(row.address); }} className="min-h-10 rounded-full bg-white/10 px-3 text-xs">Wallet</button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pane === "wallet" && wallet ? (
        <div className="mt-5">
          <div className="grid grid-cols-3 gap-2">
            <Stat k="Value" v={money(wallet.usd)} />
            <Stat k="SOL" v={num(wallet.sol, 4)} />
            <Stat k="SOL in dollars" v={money(wallet.solUsd)} />
          </div>
          <p className="mt-3 font-mono text-xs text-white/40">{short(wallet.address)}{wallet.unmarked ? ` · ${wallet.unmarked} without a price` : ""}</p>
          <ul className="mt-3 space-y-2">
            {wallet.tokens.map((row) => (
              <li key={row.mint} className="flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] px-3 py-3">
                <button type="button" onClick={() => { setMint(row.mint); void pullHolders(row.mint); }} className="min-w-0 truncate text-left font-mono text-sm">{short(row.mint)}</button>
                <span className="shrink-0 text-right font-mono text-sm tabular-nums">{num(row.ui, 4)}<span className="block text-[11px] text-white/40">{money(row.usd)}</span></span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {pane === "history" && history ? (
        <ul className="mt-5 space-y-2">
          {history.rows.map((row) => (
            <li key={row.signature} className="rounded-2xl bg-white/[0.03] px-3 py-3">
              <span className="flex items-baseline justify-between gap-2">
                <span className="font-mono text-sm">{short(row.signature)}</span>
                <span className={row.ok ? "text-xs text-[#c6f56a]" : "text-xs text-[#ff5d73]"}>{row.ok ? "Ok" : "Failed"}</span>
              </span>
              <span className="mt-1 block text-[11px] text-white/40">{when(row.time)} · {row.feeLamports.toLocaleString("en-US")} lamports{row.change ? ` · ${row.change}` : ""}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {pane === "fee" && fee ? (
        <div className="mt-5 grid gap-2 sm:grid-cols-3">
          <Stat k="Service" v={`$${fee.serviceFeeUsd.toFixed(3)}`} />
          <Stat k="Chain" v={`${fee.chain.lamports.toLocaleString("en-US")} lamports`} />
          <Stat k="Chain in dollars" v={money(fee.chain.usd)} />
          <p className="sm:col-span-3 text-sm text-white/50">{fee.note} Account {short(fee.feeAccount)}.</p>
        </div>
      ) : null}
    </section>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-2xl bg-white/[0.04] px-3 py-3">
      <p className="text-[11px] text-white/40">{k}</p>
      <p className="mt-1 font-mono text-lg tabular-nums tracking-tight">{v}</p>
    </div>
  );
}
