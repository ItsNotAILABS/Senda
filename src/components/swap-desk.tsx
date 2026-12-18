import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BRIDGE, quoteBridge, signBridge, type BridgeQuote } from "@/lib/bridge-swap";
import { bridgeRace, type RaceRow } from "@/lib/bridge-race";
import { routeField } from "@/lib/route-field";
import { USDC } from "@/lib/jup-exec";
import { SOL, quoteRoute, signRoute } from "@/lib/jup-sign";
import { connectPhantom, phantomProvider } from "@/lib/phantom";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { deskFeeLine } from "@/lib/desk-fee";
import { MarkFace } from "@/components/holding-cards";
import { cn } from "@/lib/utils";

function SolPair() {
  const wallet = useWallet();
  const [toSol, setToSol] = useState(true);
  const [amount, setAmount] = useState("5");
  const [got, setGot] = useState("");
  const [ms, setMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [landed, setLanded] = useState("");
  const [field, setField] = useState("");
  const n = Number(amount);

  useEffect(() => {
    let on = true;
    routeField()
      .then((row) => {
        if (on && row.protocols > 0) setField(`${row.protocols.toLocaleString("en-US")} protocols · ${row.chains} chains`);
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);

  useEffect(() => {
    if (!(n > 0)) {
      setGot("");
      setMs(null);
      return;
    }
    const atoms = toSol ? Math.round(n * 1e6) : Math.round(n * 1e9);
    if (atoms < 1) {
      setGot("That amount is too small.");
      return;
    }
    let on = true;
    setGot("");
    setMs(null);
    const timer = window.setTimeout(() => {
      const started = performance.now();
      void quoteRoute({
        inputMint: toSol ? USDC : SOL,
        outputMint: toSol ? SOL : USDC,
        amountRaw: atoms,
        outDecimals: toSol ? 9 : 6,
      })
        .then((quote) => {
          if (!on) return;
          setMs(Math.max(1, Math.round(performance.now() - started)));
          setGot(toSol ? `You get ${quote.outUi.toFixed(6)} SOL` : `You get $${quote.outUi.toFixed(4)} USDC`);
        })
        .catch((error: unknown) => {
          if (on) {
            setMs(null);
            setGot(error instanceof Error ? error.message : "No quote at this size.");
          }
        });
    }, 300);
    return () => {
      on = false;
      window.clearTimeout(timer);
    };
  }, [n, toSol]);

  async function sign() {
    if (!(n > 0)) return toast.error("Enter an amount.");
    setBusy(true);
    try {
      const live = phantomProvider()?.publicKey?.toString();
      const linked = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
      const owner = live || linked || (await connectPhantom());
      if (!linked) {
        const saved = wallet.linkChain(owner, "Phantom", "phantom");
        if (!saved.ok && saved.error !== "Already linked.") throw new Error(saved.error || "The wallet did not stay.");
      }
      const atoms = toSol ? Math.round(n * 1e6) : Math.round(n * 1e9);
      const quoted = await quoteRoute({
        inputMint: toSol ? USDC : SOL,
        outputMint: toSol ? SOL : USDC,
        amountRaw: atoms,
        outDecimals: toSol ? 9 : 6,
      });
      const done = await signRoute({
        owner,
        inputMint: toSol ? USDC : SOL,
        outputMint: toSol ? SOL : USDC,
        amountRaw: atoms,
        outDecimals: toSol ? 9 : 6,
        usd: toSol ? n : quoted.outUi,
      });
      toast.success(toSol ? `${done.outUi.toFixed(6)} SOL is in this wallet.` : `$${done.outUi.toFixed(2)} USDC is in this wallet.`);
      setLanded(toSol ? `${done.outUi.toFixed(4)} SOL` : `$${done.outUi.toFixed(2)}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#10141c] p-4">
      <div className="pointer-events-none absolute inset-x-8 top-[46%] h-8 overflow-hidden">
        <span className="senda-flow absolute top-3 h-[2px] w-24 rounded-full bg-[#d7e36a] shadow-[0_0_12px_#d7e36a]" />
      </div>
      <p className="text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">On Solana</p>
      <h2 className="mt-1 text-2xl">Swap</h2>
      <div key={toSol ? "pay-usdc" : "pay-sol"} className="senda-swap mt-3 rounded-2xl border border-white/10 bg-black/40 p-3">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">You pay</p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^0-9.]/g, "")); setLanded(""); }} inputMode="decimal" aria-label={toSol ? "USDC" : "SOL"} className="w-full bg-transparent font-mono text-4xl outline-none" />
          <span className="shrink-0 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">{toSol ? "USDC" : "SOL"}</span>
        </div>
      </div>
      <div className="relative z-10 -my-3 flex justify-center">
        <button type="button" onClick={() => { setToSol((v) => !v); setLanded(""); }} aria-label="Flip the pair" className={cn("grid h-11 w-11 place-items-center rounded-full bg-[#d7e36a] text-lg font-semibold text-black transition-transform duration-500", toSol ? "" : "rotate-180")}>
          ↕
        </button>
      </div>
      <div key={got || "wait"} className="senda-swap rounded-2xl border border-white/10 bg-black/30 p-3">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">You receive</p>
        <p className="mt-1 min-h-10 font-mono text-3xl tabular-nums text-[#d7e36a]">{got || (n > 0 ? "Quoting…" : "—")}</p>
        <p className="mt-1 font-mono text-[11px] text-white/40">{ms ? `${ms}ms · Jupiter, Raydium if it pays more, then DFlow if the transaction cannot be signed` : busy ? "Signing" : "The route reprints as you type."}{field ? ` · ${field}` : ""}</p>
      </div>
      {landed ? (
        <p className="senda-paint mt-3 text-center font-mono text-sm text-[#d7e36a]">{landed} landed in the wallet.</p>
      ) : null}
      <p className="mt-3 text-[11px] leading-snug text-white/40">{deskFeeLine(toSol ? n : 0)}</p>
      <button type="button" disabled={busy} onClick={() => void sign()} className="relative mt-3 min-h-12 w-full overflow-hidden rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">
        {busy ? <span className="senda-flow absolute inset-y-0 w-16 bg-white/50" /> : null}
        <span className="relative">{busy ? "Waiting on Phantom" : "Sign the swap"}</span>
      </button>
    </section>
  );
}

function RaceBoard() {
  const [usd, setUsd] = useState("100");
  const [rows, setRows] = useState<RaceRow[]>([]);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const n = Number(usd);

  async function run() {
    if (!(n >= 10)) return;
    setBusy(true);
    try {
      const got = await bridgeRace({ data: { usd: n } });
      setRows(got.rows);
      setAt(got.at);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No quotes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 p-3">
      <p className="text-sm font-semibold">Same move, four quotes</p>
      <p className="mt-1 text-xs text-muted">Solana USDC to Ethereum USDC. Relay, deBridge, Mayan, and LI.FI. The figure is what that API returned just now. The order under this is the best of Relay, LI.FI, and deBridge that actually returned a transaction. Mayan is a price here, not a signature. The other chain has not settled when you sign.</p>
      <div className="mt-2 flex gap-2">
        <input value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-black px-3 text-white" />
        <button type="button" disabled={busy} onClick={() => void run()} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Quoting" : "Quote"}</button>
      </div>
      {rows.length ? (
        <ul className="mt-3 space-y-2">
          {[...rows].sort((a, b) => (b.out ?? -1) - (a.out ?? -1)).map((row, index) => (
            <li key={row.name} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">{row.name}{index === 0 && row.out != null ? " · best" : ""}</span>
              <span className="font-mono">{row.out == null ? "—" : row.out.toFixed(2)} <span className="text-xs text-muted">{row.ms} ms</span></span>
            </li>
          ))}
          <li className="text-[11px] text-muted">{new Date(at).toLocaleString()} · ${n} in · the highest figure that came back is marked</li>
        </ul>
      ) : null}
    </section>
  );
}

export function SwapDesk() {
  const wallet = useWallet();
  const sol = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const evm = wallet.w.links.find((l) => l.kind === "evm")?.address ?? "";
  const [srcId, setSrcId] = useState("solana");
  const [dstId, setDstId] = useState("base");
  const [inSym, setInSym] = useState("USDC");
  const [outSym, setOutSym] = useState("USDC");
  const [amount, setAmount] = useState("5");
  const [quote, setQuote] = useState<BridgeQuote | null>(null);
  const [quoteMs, setQuoteMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const src = BRIDGE.find((c) => c.id === srcId) ?? BRIDGE[0];
  const dst = BRIDGE.find((c) => c.id === dstId) ?? BRIDGE[1];
  const tokenIn = src.tokens.find((t) => t.symbol === inSym) ?? src.tokens[0];
  const tokenOut = dst.tokens.find((t) => t.symbol === outSym) ?? dst.tokens[0];

  async function sender() {
    if (src.kind === "solana") {
      const live = phantomProvider()?.publicKey?.toString();
      const who = live || sol || (await connectPhantom());
      if (who !== sol) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok && linked.error !== "Already linked.") throw new Error(linked.error || "The wallet did not stay.");
      }
      return who;
    }
    if (!evm) throw new Error("Connect the Ethereum wallet on Wallets. That address signs and, if you receive there, it is where the tokens land.");
    return evm;
  }

  function recipient(): string {
    if (dst.kind === "solana") {
      if (!sol) throw new Error("Connect Phantom. The tokens land on that Solana address.");
      return sol;
    }
    if (!evm) throw new Error("Connect an Ethereum wallet. The tokens land on that address.");
    return evm;
  }

  async function quoteIt() {
    setBusy(true);
    setQuote(null);
    setQuoteMs(null);
    const started = performance.now();
    try {
      const who = await sender();
      const to = recipient();
      const next = await quoteBridge({
        src,
        dst,
        tokenIn,
        tokenOut,
        amount: Number(amount),
        sender: who,
        recipient: to,
      });
      setQuote(next);
      setQuoteMs(Math.max(1, Math.round(performance.now() - started)));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No quote.");
    } finally {
      setBusy(false);
    }
  }

  async function sign() {
    if (!quote) return;
    setBusy(true);
    try {
      const who = await sender();
      const sig = await signBridge(quote, who);
      toast.success(`Signed. ${sig.slice(0, 8)}… The other chain settles after the bridge.`);
      setQuote(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The wallet did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 px-3 py-3">
      <SolPair />
      <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Swap</p>
      <h1 className="font-display text-3xl tracking-tight">Across chains</h1>
      <p className="text-sm text-muted">
        Leaving Solana races deBridge, Relay, LI.FI, and Mayan. Arriving from an Ethereum wallet races deBridge and LI.FI. The wallet signs the order that pays more. Mayan is only in that race for USDC to USDC, and only when its fee is attached. A stablecoin quote more than 5% light is refused. The other chain has not settled when the source signature lands.
      </p>
      <RaceBoard />
      <label className="block text-xs text-muted">
        From
        <select
          value={src.id}
          onChange={(e) => {
            const c = BRIDGE.find((row) => row.id === e.target.value) ?? src;
            setSrcId(c.id);
            if (!c.tokens.some((t) => t.symbol === inSym)) setInSym(c.tokens[0].symbol);
            setQuote(null);
          }}
          className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black px-3 text-[15px] text-white"
        >
          {BRIDGE.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="mt-2 flex gap-2">
          {src.tokens.map((t) => (
            <button key={t.symbol} type="button" onClick={() => { setInSym(t.symbol); setQuote(null); }} className={cn("flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold", tokenIn.symbol === t.symbol ? "bg-accent text-accent-fg" : "border border-white/10")}>
              <MarkFace symbol={t.symbol} size={22} />
              {t.symbol}
            </button>
          ))}
        </div>
      </label>
      <label className="block text-xs text-muted">
        To
        <select
          value={dst.id}
          onChange={(e) => {
            const c = BRIDGE.find((row) => row.id === e.target.value) ?? dst;
            setDstId(c.id);
            if (!c.tokens.some((t) => t.symbol === outSym)) setOutSym(c.tokens[0].symbol);
            setQuote(null);
          }}
          className="mt-1 h-12 w-full rounded-xl border border-white/10 bg-black px-3 text-[15px] text-white"
        >
          {BRIDGE.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <div className="mt-2 flex gap-2">
          {dst.tokens.map((t) => (
            <button key={t.symbol} type="button" onClick={() => { setOutSym(t.symbol); setQuote(null); }} className={cn("flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full text-sm font-semibold", tokenOut.symbol === t.symbol ? "bg-accent text-accent-fg" : "border border-white/10")}>
              <MarkFace symbol={t.symbol} size={22} />
              {t.symbol}
            </button>
          ))}
        </div>
      </label>
      <label className="block text-xs text-muted">
        Amount
        <input value={amount} onChange={(e) => { setAmount(e.target.value.replace(/[^0-9.]/g, "")); setQuote(null); }} inputMode="decimal" className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
      </label>
      <button type="button" disabled={busy} onClick={() => void quoteIt()} className="min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold disabled:opacity-40">
        {busy && !quote ? "Quoting…" : "Quote"}
      </button>
      {quote ? (
        <div className="senda-sheet relative overflow-hidden rounded-2xl border border-white/10 bg-[#10131c] p-4">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-8 overflow-hidden">
            <span className="senda-flow absolute top-3 h-[2px] w-20 bg-accent" />
          </div>
          <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">{src.name} → {dst.name}</p>
          <p className="mt-2 text-sm">You send {quote.send} {tokenIn.symbol}.</p>
          <p className="senda-paint mt-1 font-mono text-3xl tabular-nums text-accent">≈ {quote.receive.toFixed(4)} {quote.receiveSymbol}</p>
          {quote.hops.length ? (
            <ol className="mt-3 space-y-1">
              {quote.hops.map((row, index) => (
                <li key={row} className="text-sm text-white/80">{index + 1}. {row}</li>
              ))}
            </ol>
          ) : null}
          <p className="mt-1 text-xs text-muted">{quoteMs ? `${quoteMs}ms to build this order. ` : ""}{quote.cut} The other chain settles after you sign.</p>
          <button type="button" disabled={busy} onClick={() => void sign()} className="relative mt-3 min-h-11 w-full overflow-hidden rounded-full bg-accent text-sm font-semibold text-accent-fg disabled:opacity-40">
            {busy ? <span className="senda-flow absolute inset-y-0 w-16 bg-white/40" /> : null}
            <span className="relative">{busy ? "Waiting on the wallet" : "Sign"}</span>
          </button>
        </div>
      ) : null}
    </main>
  );
}
