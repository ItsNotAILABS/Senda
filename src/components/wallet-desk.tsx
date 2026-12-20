import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { quoteRoute, signRoute, SOL, type RouteQuote } from "@/lib/jup-sign";
import { USDC } from "@/lib/jup-exec";
import { connectPhantom, mintDecimals, readChain, sendVersioned, splHolding, chainRpc, liveSolAddress, pickOwner, type ChainWallet } from "@/lib/phantom";
import { userStopped } from "@/lib/account-book";
import { MarkFace } from "@/components/holding-cards";
import { assertCanSign } from "@/lib/wallets";
import { AccountBar } from "@/components/account-bar";
import { type EngineWin } from "@/lib/convert-engine";
import { dflowExact } from "@/lib/dflow";
import { raydiumSwap } from "@/lib/raydium";
import { bindDflowTx } from "@/lib/dflow-bind";
import { SWAP_BOOK, SWAP_GROUPS, swapCoin, swapDecimals, type SwapCoin } from "@/lib/swap-book";
import { getHouse, formatUsd, type HouseListing } from "@/lib/sol-house";
import { spendable } from "@/lib/prestock";
import { payUsdc } from "@/lib/solana-pay";
import { USDPT } from "@/lib/usdpt";
import { fileFill, holdFill, releaseFill } from "@/lib/trade-log";
import { spendCap } from "@/lib/spend-cap";
import { markHolds, type HoldMark } from "@/lib/hold-marks";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

type Pay = string;

export function WalletDesk({ buy, view = "all" }: { buy?: string; view?: "all" | "swap" | "sell" | "card" }) {
  const wallet = useWallet();
  const [owner, setOwner] = useState(() => pickOwner(wallet.w.links));
  const [snap, setSnap] = useState<ChainWallet | null>(null);
  const [house, setHouse] = useState<HouseListing[]>([]);
  const [solPx, setSolPx] = useState(0);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState<Pay>(USDC);
  const [recv, setRecv] = useState(() => {
    try {
      const mint = sessionStorage.getItem("senda.swap.recv") || "";
      if (mint.length >= 32) {
        sessionStorage.removeItem("senda.swap.recv");
        return mint;
      }
    } catch {
      /* private mode keeps SOL */
    }
    return SOL;
  });
  const [sheet, setSheet] = useState<null | "pay" | "recv">(null);
  const [find, setFind] = useState("");
  const [raw, setRaw] = useState("0.1");
  const [quote, setQuote] = useState<RouteQuote | null>(null);
  const [hops, setHops] = useState<RouteQuote[]>([]);
  const [winner, setWinner] = useState<EngineWin>("jupiter");
  const [backups, setBackups] = useState<Array<"jupiter" | "dflow" | "raydium">>([]);
  const [jupRaw, setJupRaw] = useState("0");
  const [qErr, setQErr] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deal, setDeal] = useState<"" | "move" | "land">("");
  const [flip, setFlip] = useState(0);
  const [sellMint, setSellMint] = useState("");
  const [sellUsd, setSellUsd] = useState(10);
  const [sellBusy, setSellBusy] = useState(false);
  const [sellSig, setSellSig] = useState<string | null>(null);
  const [sellOut, setSellOut] = useState<number | null>(null);
  const [sellErr, setSellErr] = useState("");
  const [spot, setSpot] = useState<Map<string, number>>(() => new Map());
  const [named, setNamed] = useState<Record<string, HoldMark>>({});
  const [jupTo, setJupTo] = useState("");
  const [jupUsd, setJupUsd] = useState(10);
  const [jupBusy, setJupBusy] = useState(false);

  useEffect(() => {
    setOwner((now) => now || pickOwner(wallet.w.links));
  }, [wallet.w.links]);

  useEffect(() => {
    if (view !== "sell") return;
    try {
      const mint = sessionStorage.getItem("senda.sell.mint") || "";
      if (mint.length >= 32) setSellMint(mint);
    } catch {
      /* the list still opens on the first holding */
    }
  }, [view]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("senda.jup.card") || "";
      if (saved) setJupTo(saved);
    } catch {
      /* a paste still works */
    }
  }, []);

  useEffect(() => {
    if (!buy) return;
    const hit = SWAP_BOOK.find((c) => c.symbol === buy || c.mint === buy);
    if (hit) setRecv(hit.mint);
  }, [buy]);

  useEffect(() => {
    let live = true;
    getHouse()
      .then((h) => live && setHouse(h))
      .catch(() => undefined);
    quoteRoute({ inputMint: SOL, outputMint: USDC, amountRaw: 1e9, outDecimals: 6 })
      .then((q) => live && setSolPx(q.outUi))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!owner) {
      setSnap(null);
      return;
    }
    let live = true;
    const pull = () => {
      readChain(owner)
        .then((s) => {
          if (!live) return;
          setSnap(s);
          setErr("");
        })
        .catch((e: unknown) => live && setErr(e instanceof Error ? e.message : "Could not read the wallet."));
    };
    pull();
    const id = window.setInterval(pull, 20_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [owner]);

  useEffect(() => {
    if (!snap) return;
    const ids = [SOL, ...snap.tokens.map((token) => token.mint)].filter((mint, index, all) => mint !== USDC && all.indexOf(mint) === index);
    if (!ids.length) return;
    let live = true;
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 40) chunks.push(ids.slice(i, i + 40));
    void Promise.all(
      chunks.map((chunk) =>
        fetch(`https://lite-api.jup.ag/price/v3?ids=${chunk.join(",")}`, { headers: { accept: "application/json" } })
          .then((res) => res.json() as Promise<Record<string, { usdPrice?: number }>>)
          .catch(() => ({}) as Record<string, { usdPrice?: number }>),
      ),
    ).then((pages) => {
      if (!live) return;
      const next = new Map<string, number>();
      for (const body of pages) {
        for (const id of ids) {
          const px = Number(body[id]?.usdPrice);
          if (px > 0) next.set(id, px);
        }
      }
      setSpot(next);
    });
    const nameChunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 48) nameChunks.push(ids.slice(i, i + 48));
    void Promise.all(nameChunks.map((chunk) => markHolds({ data: chunk }).catch(() => ({}) as Record<string, HoldMark>))).then((pages) => {
      if (!live) return;
      setNamed(Object.assign({}, ...pages));
    });
    return () => {
      live = false;
    };
  }, [snap]);

  const marks = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of house) if (n.venue === "prestocks" && n.last > 0) m.set(n.mint, n.last);
    return m;
  }, [house]);

  const held = useMemo(() => {
    if (!snap) return [];
    const out: Array<{ symbol: string; name: string; icon: string; mint: string; ui: number; decimals: number; price: number }> = [];
    const priceOf = (mint: string) => spot.get(mint) || named[mint]?.usd || marks.get(mint) || (mint === SOL ? solPx : 0);
    if ((snap.sol ?? 0) > 0) out.push({ symbol: "SOL", name: "Solana", icon: named[SOL]?.icon || "", mint: SOL, ui: snap.sol, decimals: 9, price: priceOf(SOL) });
    for (const token of snap.tokens) {
      if (!(token.ui > 0) || token.mint === USDC) continue;
      const known = swapCoin(token.mint);
      const mark = named[token.mint];
      out.push({
        symbol: mark?.symbol || known?.symbol || token.symbol,
        name: mark?.name || known?.symbol || token.symbol,
        icon: mark?.icon || "",
        mint: token.mint,
        ui: token.ui,
        decimals: token.decimals || known?.decimals || 6,
        price: priceOf(token.mint),
      });
    }
    return out.sort((a, b) => b.ui * b.price - a.ui * a.price || b.ui - a.ui);
  }, [snap, marks, spot, solPx, named]);

  const payMint = pay;
  const recvMint = recv;
  const payCoin = swapCoin(payMint);
  const amount = Number(raw) || 0;
  const payHeld = payMint === SOL ? (snap?.sol ?? 0) : (snap?.tokens.find((t) => t.mint === payMint)?.ui ?? 0);
  const payUsd = payMint === SOL ? amount * solPx : payCoin?.group === "Cash" && payCoin.symbol !== "EURC" ? amount : amount * (marks.get(payMint) ?? 0);

  function labelOf(mint: string) {
    return swapCoin(mint)?.symbol || snap?.tokens.find((t) => t.mint === mint)?.symbol || (mint === SOL ? "SOL" : `${mint.slice(0, 4)}…${mint.slice(-4)}`);
  }

  async function decimalsOf(mint: string) {
    const known = swapDecimals(mint);
    if (known != null) return known;
    const held = snap?.tokens.find((t) => t.mint === mint);
    if (held && held.decimals > 0) return held.decimals;
    if (mint === USDC) return 6;
    return mintDecimals(mint);
  }

  useEffect(() => {
    if (!(amount > 0) || !recvMint || payMint === recvMint) {
      setQuote(null);
      setHops([]);
      setWinner("jupiter");
      setBackups([]);
      setQuoting(false);
      return;
    }
    let live = true;
    setQuoting(true);
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const dIn = await decimalsOf(payMint);
          const dOut = await decimalsOf(recvMint);
          const rawIn = Math.floor(amount * 10 ** dIn);
          const asRaw = (value: string) => (/^\d+$/.test(value) ? BigInt(value) : 0n);
          const [direct, alt, ray] = await Promise.all([
            quoteRoute({ inputMint: payMint, outputMint: recvMint, amountRaw: rawIn, outDecimals: dOut }).then(
              (q) => ({ ok: true as const, q, reason: "" }),
              (error: unknown) => ({ ok: false as const, q: null, reason: error instanceof Error ? error.message : "Jupiter did not quote." }),
            ),
            dflowExact({ data: { inputMint: payMint, outputMint: recvMint, amount: rawIn } }).catch(() => ({ ok: false as const, reason: "DFlow did not answer." })),
            raydiumSwap({ data: { inputMint: payMint, outputMint: recvMint, amount: rawIn } }).catch(() => ({ ok: false as const, reason: "Raydium did not answer." })),
          ]);
          if (!live) return;
          const asQuote = (outAmount: string, minAmount: string, impactPct: string, route: string): RouteQuote => {
            const impact = Math.abs(Number(impactPct || 0));
            return {
              inAmount: String(rawIn),
              outAmount,
              outUi: Number(outAmount) / 10 ** dOut,
              minUi: Number(minAmount || outAmount) / 10 ** dOut,
              impact,
              route,
            };
          };
          const cands: Array<{ id: "jupiter" | "dflow" | "raydium"; out: bigint; quote: RouteQuote }> = [];
          if (direct.ok) cands.push({ id: "jupiter", out: asRaw(direct.q.outAmount), quote: direct.q });
          if (alt.ok) {
            cands.push({
              id: "dflow",
              out: asRaw(alt.outAmount),
              quote: asQuote(alt.outAmount, alt.otherAmountThreshold, alt.priceImpactPct, alt.venue && alt.venue !== "DFlow" ? `DFlow · ${alt.venue}` : "DFlow"),
            });
          }
          if (ray.ok) cands.push({ id: "raydium", out: asRaw(ray.outAmount), quote: asQuote(ray.outAmount, ray.otherAmountThreshold, ray.priceImpactPct, ray.venue) });
          cands.sort((a, b) => (a.out === b.out ? 0 : a.out > b.out ? -1 : 1));
          const best = cands[0];
          if (best && best.out > 0n) {
            setQuote(best.quote);
            setHops([best.quote]);
            setWinner(best.id);
            setBackups(cands.slice(1).map((row) => row.id));
            setJupRaw(direct.ok ? direct.q.outAmount : "0");
            setQErr("");
            return;
          }
          if (payMint === USDC || recvMint === USDC) throw new Error(direct.reason || (alt.ok ? "No route." : alt.reason));
          const mid = await quoteRoute({ inputMint: payMint, outputMint: USDC, amountRaw: rawIn, outDecimals: 6 });
          const secondRaw = Math.floor(mid.outUi * 1e6);
          if (!(secondRaw > 0)) throw new Error("The first leg would not leave USDC.");
          const next = await quoteRoute({ inputMint: USDC, outputMint: recvMint, amountRaw: secondRaw, outDecimals: dOut });
          if (!live) return;
          setQuote(next);
          setHops([mid, next]);
          setWinner("via-usdc");
          setBackups([]);
          setJupRaw(mid.outAmount);
          setQErr("");
        } catch (e: unknown) {
          if (!live) return;
          setQuote(null);
          setHops([]);
          setWinner("jupiter");
          setBackups([]);
          setQErr(e instanceof Error ? e.message : "No route.");
        } finally {
          if (live) setQuoting(false);
        }
      })();
    }, 280);
    return () => {
      live = false;
      window.clearTimeout(t);
      setQuoting(false);
    };
  }, [amount, payMint, recvMint]);

  useEffect(() => {
    if (held.length === 0) return;
    if (held.some((h) => h.mint === sellMint)) return;
    setSellMint(held[0].mint);
  }, [held, sellMint]);

  async function go() {
    if (!quote || !recvMint) return;
    setBusy(true);
    setDeal("move");
    holdFill();
    let sent = false;
    try {
      let who = owner || (await connectPhantom());
      if (!owner) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok && linked.error !== "Already linked.") throw new Error(linked.error || "Could not keep the address.");
        setOwner(who);
      }
      assertCanSign(who);
      const dIn = await decimalsOf(payMint);
      const dOut = await decimalsOf(recvMint);
      let usd = payUsd;
      if (!(usd > 0)) {
        usd = recvMint === USDC ? quote.outUi : (await quoteRoute({ inputMint: payMint, outputMint: USDC, amountRaw: Math.floor(amount * 10 ** dIn), outDecimals: 6 })).outUi;
      }
      if (!(usd > 0)) throw new Error("No dollar mark on this size. Nothing was sent.");
      if (usd > spendCap()) throw new Error(`That is about $${usd.toFixed(0)}. Your send cap is $${spendCap()}. Raise it on Your money.`);
      const signDflow = async () => {
        const rawIn = Math.floor(amount * 10 ** dIn);
        const row = await dflowExact({ data: { inputMint: payMint, outputMint: recvMint, amount: rawIn, owner: who } });
        if (!row.ok || !row.transaction) throw new Error(row.ok ? "DFlow did not return a transaction." : row.reason);
        const tx = await bindDflowTx(
          { quote: row, transaction: row.transaction, owner: who, inputMint: payMint, outputMint: recvMint, amount: rawIn, jupiterOut: jupRaw || "0" },
          chainRpc,
        );
        const sig = await sendVersioned(tx);
        const outUi = Number(row.outAmount) / 10 ** dOut;
        fileFill({
          owner: who,
          symbol: recvLabel,
          title: `${payLabel} → ${recvLabel}`,
          side: recvMint === USDC ? "sell" : "buy",
          usd,
          mint: recvMint,
          signature: sig,
          qty: Number.isFinite(outUi) ? outUi : undefined,
          paidUi: amount,
          paidAsset: payLabel,
          receivedAsset: recvLabel,
          quotedUi: Number.isFinite(outUi) ? outUi : undefined,
          slippageBps: 100,
          route: row.venue && row.venue !== "DFlow" ? `DFlow · ${row.venue}` : "DFlow",
        });
        toast.success(`Swapped ${payLabel} for ${recvLabel}`);
      };
      const signRay = async () => {
        const rawIn = Math.floor(amount * 10 ** dIn);
        const row = await raydiumSwap({ data: { inputMint: payMint, outputMint: recvMint, amount: rawIn, owner: who } });
        if (!row.ok || row.transactions.length === 0) throw new Error(row.ok ? "Raydium did not return a transaction." : row.reason);
        const { installSendBuffer } = await import("@/lib/buffer-polyfill");
        installSendBuffer();
        const { Buffer } = await import("buffer");
        const { VersionedTransaction } = await import("@solana/web3.js");
        let sig = "";
        for (const rawTx of row.transactions) {
          const tx = VersionedTransaction.deserialize(Uint8Array.from(Buffer.from(rawTx, "base64")));
          sig = await sendVersioned(tx);
        }
        const outUi = Number(row.outAmount) / 10 ** dOut;
        fileFill({
          owner: who,
          symbol: recvLabel,
          title: `${payLabel} → ${recvLabel}`,
          side: recvMint === USDC ? "sell" : "buy",
          usd,
          mint: recvMint,
          signature: sig,
          qty: Number.isFinite(outUi) ? outUi : undefined,
          paidUi: amount,
          paidAsset: payLabel,
          receivedAsset: recvLabel,
          quotedUi: Number.isFinite(outUi) ? outUi : undefined,
          slippageBps: 50,
          route: row.venue,
        });
        toast.success(`Swapped ${payLabel} for ${recvLabel}`);
      };
      const signJup = async () => {
        const plan = hops.length > 1 ? hops : [quote];
        let stepIn = Math.floor(amount * 10 ** dIn);
        for (let i = 0; i < plan.length; i += 1) {
          const inputMint = i === 0 ? payMint : USDC;
          const outputMint = i === plan.length - 1 ? recvMint : USDC;
          const outDecimals = outputMint === USDC ? 6 : dOut;
          if (i > 0) {
            const held = await splHolding(who, USDC);
            stepIn = Math.min(stepIn, Number(held.raw));
          }
          if (!(stepIn > 0)) throw new Error("The first leg did not leave USDC to convert.");
          const done = await signRoute({
            owner: who,
            inputMint,
            outputMint,
            amountRaw: stepIn,
            outDecimals,
            usd,
            symbol: i === plan.length - 1 ? recvLabel : "USDC",
            paidSymbol: i === 0 ? payLabel : "USDC",
            recvSymbol: i === plan.length - 1 ? recvLabel : "USDC",
            asSwap: true,
          });
          toast.success(plan.length > 1 ? `Leg ${i + 1} of ${plan.length}` : `Swapped ${payLabel} for ${recvLabel}`);
          stepIn = Math.floor(done.outUi * 10 ** (outputMint === USDC ? 6 : dOut));
        }
      };
      const order = [winner === "via-usdc" ? "jupiter" : winner, ...backups].filter((id, index, all) => id && all.indexOf(id) === index);
      let missed = "";
      for (const id of order) {
        try {
          if (id === "dflow") await signDflow();
          else if (id === "raydium") await signRay();
          else await signJup();
          readChain(who).then((s) => setSnap(s)).catch(() => undefined);
          sent = true;
          return;
        } catch (error) {
          const msg = error instanceof Error ? error.message : "The swap did not send.";
          if (userStopped(msg) || /signature/i.test(msg) || id === order[order.length - 1]) throw error;
          missed = msg;
          toast("Trying another route.");
        }
      }
      throw new Error(missed || "The swap did not send.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The swap did not send.");
    } finally {
      if (sent) {
        setDeal("land");
        await new Promise((resolve) => window.setTimeout(resolve, 2800));
        releaseFill();
        await new Promise((resolve) => window.setTimeout(resolve, 440));
      } else releaseFill();
      setDeal("");
      setBusy(false);
    }
  }

  async function sellBack() {
    const row = held.find((h) => h.mint === sellMint) ?? held[0];
    if (!row) return;
    if (!(row.price > 0)) {
      setSellErr("No live price. Nothing was sent.");
      setSellSig(null);
      setSellOut(null);
      return;
    }
    const worth = row.ui * row.price;
    const slice = Math.min(sellUsd, worth);
    if (!(slice > 0)) {
      setSellErr("Enter a size.");
      setSellSig(null);
      setSellOut(null);
      return;
    }
    setSellBusy(true);
    setSellErr("");
    setSellSig(null);
    setSellOut(null);
    try {
      const who = owner || (await connectPhantom());
      if (!owner) {
        const linked = wallet.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "Could not keep the address.");
      }
      const qty = Math.min(row.ui, slice / row.price);
      const rawIn = Math.floor(qty * 10 ** row.decimals);
      if (!(rawIn > 0)) throw new Error("That size is smaller than one unit of the token.");
      const done = await signRoute({
        owner: who,
        inputMint: row.mint,
        outputMint: USDC,
        amountRaw: rawIn,
        outDecimals: 6,
        usd: slice,
        symbol: "USDC",
        paidSymbol: row.symbol,
        recvSymbol: "USDC",
        asSwap: true,
      });
      setSellSig(done.signature);
      setSellOut(done.outUi);
      toast.success(`Sold ${row.symbol}. ${done.signature.slice(0, 8)}…`);
      readChain(who)
        .then((s) => setSnap(s))
        .catch(() => undefined);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "The swap did not send.";
      setSellErr(msg);
      toast.error(msg);
    } finally {
      setSellBusy(false);
    }
  }

  function pickSide(mint: string) {
    if (sheet === "pay") {
      if (mint === recvMint) setRecv(payMint);
      setPay(mint);
    } else {
      if (mint === payMint) setPay(recvMint);
      setRecv(mint);
    }
    setSheet(null);
    setFind("");
  }

  const payLabel = labelOf(payMint);
  const recvLabel = labelOf(recvMint);
  const sellRow = held.find((h) => h.mint === sellMint) ?? held[0] ?? null;
  const sellWorth = sellRow && sellRow.price > 0 ? sellRow.ui * sellRow.price : 0;
  const sellSlice = sellWorth > 0 ? Math.min(sellUsd, sellWorth) : 0;
  const closing = sellRow != null && sellWorth > 0 && sellSlice >= sellWorth - 0.01;

  useEffect(() => {
    if (view !== "sell" || !sellRow || !(sellRow.price > 0)) return;
    let flag = "";
    try {
      flag = sessionStorage.getItem("senda.sell.close") || "";
    } catch {
      return;
    }
    if (flag !== sellRow.mint) return;
    setSellUsd(spendable(sellRow.ui, sellRow.price) || sellRow.ui * sellRow.price);
    sessionStorage.removeItem("senda.sell.close");
  }, [view, sellRow]);

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      <style>{`
        .swap-flip {
          display: grid;
          place-items: center;
          width: 58px;
          height: 58px;
          border-radius: 18px;
          border: 1px solid rgba(255,255,255,0.45);
          background:
            linear-gradient(165deg, rgba(255,255,255,0.55), rgba(255,255,255,0.08) 38%, rgba(0,0,0,0.55) 72%),
            radial-gradient(circle at 28% 18%, #f7f3ea, #c6b48a 34%, #5c564c 62%, #12141a 100%);
          box-shadow:
            inset 0 1px 0 rgba(255,255,255,0.75),
            inset 0 -10px 16px rgba(0,0,0,0.45),
            0 12px 28px rgba(0,0,0,0.5);
          color: #1c160e;
          transition: transform 500ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .swap-flip-sheen {
          position: absolute;
          inset: 3px;
          border-radius: 15px;
          background: linear-gradient(115deg, rgba(255,255,255,0.55), transparent 42%, rgba(255,255,255,0.08) 70%);
          pointer-events: none;
        }
        .swap-flip-mark {
          position: relative;
          font-size: 22px;
          font-weight: 700;
          text-shadow: 0 1px 0 rgba(255,255,255,0.45);
        }
      `}</style>
      <AccountBar links={wallet.w.links} onPick={setOwner} quiet />
      {deal === "land" && typeof document !== "undefined"
        ? createPortal(
            <div className="swap-land fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#050508]/88 backdrop-blur-md" aria-hidden>
              <div className="swap-land-stage relative h-64 w-80">
                <span className="swap-ink" />
                <span className="swap-plume" />
                <span className="swap-plume swap-plume-b" />
                <span className="swap-land-ring" />
                <span className="swap-land-pay">
                  <MarkFace symbol={payLabel} mint={payMint} size={88} />
                </span>
                <span className="swap-land-recv">
                  <MarkFace symbol={recvLabel} mint={recvMint} size={88} />
                </span>
                <p className="swap-land-amt font-mono tabular-nums">
                  {quote ? quote.outUi.toLocaleString("en-US", { maximumFractionDigits: 6 }) : ""} {recvLabel}
                </p>
              </div>
              <p className="swap-land-word">{payLabel} for {recvLabel}</p>
            </div>,
            document.body,
          )
        : null}
      {view === "swap" || view === "all" ? (
      <>
      <section className="glass-dark relative overflow-hidden rounded-[22px] border border-white/10 p-4">
        {deal === "move" ? (
          <div className="pointer-events-none absolute inset-0 z-20 bg-black/20">
            <span className="senda-deal-pay">
              <MarkFace symbol={payLabel} mint={payMint} size={64} />
            </span>
            <span className="senda-deal-recv">
              <MarkFace symbol={recvLabel} mint={recvMint} size={64} />
            </span>
          </div>
        ) : quote ? (
          <span className="senda-flow pointer-events-none absolute top-[46%] left-0 h-[2px] w-24 rounded-full bg-[#d7e36a]/80" />
        ) : null}
        <div key={`pay-${payMint}`} className="senda-swap rounded-2xl border border-white/10 bg-black/40 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] tracking-[0.16em] text-subtle uppercase">You pay</p>
            <button type="button" onClick={() => { setFind(""); setSheet("pay"); }} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-sm font-semibold">
              <MarkFace symbol={payLabel} mint={payMint} size={28} />
              {payLabel}
              <span className="text-white/50">▾</span>
            </button>
          </div>
          <input
            value={raw}
            onChange={(e) => setRaw(e.target.value.replace(/[^0-9.]/g, ""))}
            inputMode="decimal"
            aria-label="Amount to pay"
            className="mt-1 w-full bg-transparent font-mono text-4xl tabular-nums tracking-tight outline-none"
          />
          <p className="font-mono text-xs text-muted tabular-nums">
            {payHeld.toLocaleString("en-US", { maximumFractionDigits: 6 })} {payLabel} in this wallet
            {payUsd > 0 ? ` · $${payUsd.toFixed(2)}` : ""}
          </p>
          <div className="mt-3 flex gap-2">
            {[
              ["25%", 0.25],
              ["Half", 0.5],
              ["Max", 1],
            ].map(([label, frac]) => (
              <button
                key={String(label)}
                type="button"
                onClick={() => {
                  const cap = payMint === SOL ? Math.max(0, payHeld - 0.02) : payHeld;
                  setRaw(String(Math.floor(cap * Number(frac) * 1e6) / 1e6 || 0));
                }}
                className="min-h-9 rounded-full bg-white/10 px-3 text-xs"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="-my-3 flex justify-center">
          <button
            type="button"
            aria-label="Flip the pair"
            onClick={() => { setPay(recvMint); setRecv(payMint); setFlip((n) => n + 1); }}
            className="swap-flip relative z-10"
            style={{ transform: `rotate(${flip * 180}deg)` }}
          >
            <span className="swap-flip-sheen" />
            <span className="swap-flip-mark">↕</span>
          </button>
        </div>

        <div key={`recv-${recvMint}-${quote?.outUi ?? "wait"}`} className="senda-swap rounded-2xl border border-white/10 bg-black/30 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] tracking-[0.16em] text-subtle uppercase">You receive</p>
            <button type="button" onClick={() => { setFind(""); setSheet("recv"); }} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-white/10 py-1 pr-3 pl-1 text-sm font-semibold">
              <MarkFace symbol={recvLabel} mint={recvMint} size={28} />
              {recvLabel}
              <span className="text-white/50">▾</span>
            </button>
          </div>
          <p key={quote?.outAmount || "empty"} className={cn("senda-paint mt-1 font-mono text-4xl tabular-nums tracking-tight text-[#d7e36a]", busy && "senda-land")}>
            {quote ? quote.outUi.toLocaleString("en-US", { maximumFractionDigits: 6 }) : amount > 0 && payMint !== recvMint ? "…" : "—"}
          </p>
          {quote && amount > 0 ? (
            <p className="mt-2 font-mono text-xs text-white/45 tabular-nums">1 {payLabel} ≈ {(quote.outUi / amount).toLocaleString("en-US", { maximumFractionDigits: 6 })} {recvLabel}</p>
          ) : null}
          {quote ? (
            <p className="mt-2 inline-flex max-w-full items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[11px] text-white/70">
              <span className={cn("size-1.5 shrink-0 rounded-full bg-[#d7e36a]", quoting && "senda-dot")} />
              <span className="truncate">{quote.route}</span>
              <span className="shrink-0 text-white/40">{quote.impact.toFixed(2)}%</span>
            </p>
          ) : (
            <p className="mt-1 text-xs text-muted">{quoting ? "Finding the best price" : qErr && amount > 0 && payMint !== recvMint ? qErr : ""}</p>
          )}
        </div>

        {err ? <p className="mt-3 text-sm text-down">{err}</p> : null}
        {!owner ? <p className="mt-3 text-xs text-muted">Connect a wallet to see what you hold.</p> : null}

        <button
          type="button"
          disabled={busy || sellBusy || !quote}
          onClick={() => void go()}
          className="mt-4 min-h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-50"
        >
          {busy ? "Confirm in the wallet" : `Swap ${payLabel} for ${recvLabel}`}
        </button>
      </section>

      {sheet ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center" onClick={() => setSheet(null)}>
          <div className="flex max-h-[86vh] w-full max-w-md flex-col rounded-t-3xl border border-white/10 bg-[#0c0e14] sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <div className="border-b border-white/10 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">{sheet === "pay" ? "Pay with" : "Receive"}</p>
                <button type="button" onClick={() => setSheet(null)} className="min-h-9 rounded-full px-3 text-sm text-white/60">Close</button>
              </div>
              <input
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="Search name or ticker"
                className="min-h-11 w-full rounded-xl border border-white/10 bg-black px-3 text-sm outline-none"
                autoFocus
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              <SwapList
                title="In this wallet"
                rows={walletCoins(snap)}
                find={find}
                balance={(mint) => (mint === SOL ? snap?.sol ?? 0 : snap?.tokens.find((t) => t.mint === mint)?.ui ?? 0)}
                onPick={(mint) => pickSide(mint)}
              />
              {SWAP_GROUPS.map((group) => (
                <SwapList
                  key={group}
                  title={group}
                  rows={SWAP_BOOK.filter((c) => c.group === group)}
                  find={find}
                  balance={(mint) => (mint === SOL ? snap?.sol ?? 0 : snap?.tokens.find((t) => t.mint === mint)?.ui ?? 0)}
                  onPick={(mint) => pickSide(mint)}
                />
              ))}
              <p className="px-2 py-3 text-[11px] leading-snug text-white/40">
                Robinhood Chain, BNB Chain, and Arc are not on this list. Jupiter cannot swap those tokens inside this Solana wallet.
              </p>
            </div>
          </div>
        </div>
      ) : null}
      </>
      ) : null}

      {view === "sell" || view === "all" ? (
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] tracking-[0.16em] text-subtle uppercase">Sell back</p>
          {sellRow && sellRow.price > 0 ? (
            <p className="font-mono text-sm tabular-nums text-muted">Raise ${spendable(sellRow.ui, sellRow.price).toFixed(2)}</p>
          ) : null}
        </div>
        {!owner ? (
          <p className="mt-3 text-sm text-muted">Connect Phantom.</p>
        ) : !snap && !err ? (
          <p className="mt-3 text-sm text-muted">Reading the wallet…</p>
        ) : held.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing in this wallet to sell.</p>
        ) : sellRow ? (
          <div className="mt-3">
            <ul className="overflow-hidden rounded-2xl border border-white/10">
              {held.map((h) => {
                const on = sellRow.mint === h.mint;
                const dollars = h.price > 0 ? h.ui * h.price : 0;
                const qty = h.ui >= 1 ? h.ui.toLocaleString("en-US", { maximumFractionDigits: 4 }) : h.ui.toLocaleString("en-US", { maximumFractionDigits: 6 });
                return (
                  <li key={h.mint} className="border-t border-white/8 first:border-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSellMint(h.mint);
                        setSellSig(null);
                        setSellOut(null);
                        setSellErr("");
                      }}
                      className={cn("flex w-full items-center gap-3 px-3 py-2.5 text-left", on ? "bg-[#d7e36a] text-black" : "bg-transparent")}
                    >
                      {h.icon ? (
                        <img src={h.icon} alt="" className="size-8 shrink-0 rounded-full bg-black/20 object-cover" />
                      ) : (
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold", on ? "bg-black/10" : "bg-white/10")}>{h.symbol.slice(0, 1)}</span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{h.symbol}</span>
                        <span className={cn("block truncate text-[11px]", on ? "text-black/60" : "text-white/40")}>{h.name}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block font-mono text-sm tabular-nums">{qty}</span>
                        <span className={cn("block font-mono text-[11px] tabular-nums", on ? "text-black/60" : "text-white/40")}>{dollars > 0 ? `$${dollars.toFixed(2)}` : "—"}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                value={sellUsd}
                onChange={(e) => {
                  setSellUsd(Math.max(0, Number(e.target.value) || 0));
                  setSellSig(null);
                  setSellOut(null);
                  setSellErr("");
                }}
                inputMode="decimal"
                aria-label="Dollars to sell for USDC"
                className="min-h-11 w-28 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-lg tabular-nums outline-none"
              />
              {[1, 10, 25, 100].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setSellUsd(n);
                    setSellSig(null);
                    setSellOut(null);
                    setSellErr("");
                  }}
                  className={cn(
                    "min-h-9 rounded-full px-3 font-mono text-xs tabular-nums",
                    sellUsd === n ? "bg-accent text-accent-fg" : "border border-white/10 text-muted",
                  )}
                >
                  ${n}
                </button>
              ))}
              {sellWorth > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSellUsd(spendable(sellRow.ui, sellRow.price) || sellWorth);
                    setSellSig(null);
                    setSellOut(null);
                    setSellErr("");
                  }}
                  className="min-h-9 rounded-full border border-white/10 px-3 font-mono text-xs text-muted"
                >
                  Max
                </button>
              ) : null}
            </div>
            <button
              type="button"
              disabled={sellBusy || busy || !(sellSlice > 0)}
              onClick={() => void sellBack()}
              className="mt-3 min-h-12 w-full rounded-full bg-accent text-sm font-semibold text-accent-fg disabled:opacity-60"
            >
              {sellBusy ? "Waiting for the wallet…" : closing ? `Close ${sellRow?.symbol ?? ""}` : `Sell $${sellSlice.toFixed(2)}`}
            </button>
          </div>
        ) : null}
        {sellRow && sellRow.price > 0 ? (
          <p className="mt-2 font-mono text-xs tabular-nums text-subtle">{formatUsd(sellRow.price)} live</p>
        ) : sellRow && !(sellRow.price > 0) ? (
          <p className="mt-2 text-sm text-down">No live print for {sellRow.symbol}. Nothing will be sent.</p>
        ) : null}
        {sellSig ? (
          <div className="mt-3">
            {sellOut != null ? (
              <p className="font-mono text-sm tabular-nums">Jupiter out {sellOut.toLocaleString("en-US", { maximumFractionDigits: 4 })} USDC</p>
            ) : null}
            <a href={`https://solscan.io/tx/${sellSig}`} target="_blank" rel="noreferrer" className="mt-1 block font-mono text-xs break-all text-accent">
              {sellSig}
            </a>
          </div>
        ) : null}
        {sellErr ? <p className="mt-2 text-sm text-down">{sellErr}</p> : null}
        <p className="mt-3 text-xs leading-relaxed text-white/40">Closes into USDC. Phantom signs the swap. This desk does not hold the token.</p>
      </section>
      ) : null}

      {view === "card" || view === "all" ? (
      <>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-[#d7e36a] uppercase">Jupiter Card</p>
        <h2 className="mt-2 text-2xl tracking-tight">A Visa funded with USDC</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          Rain or DCS issues the card. Jupiter assigns one, from the country on the Global ID. You hold one issuer. The card balance is in USD. On Solana, USDC and USDT deposit with no processing fee. Rain credits them 1:1 and they stay on-chain as collateral.
        </p>
        <ol className="mt-4 space-y-3 text-sm">
          <li>
            <p className="font-semibold">1. Open the card in Jupiter</p>
            <p className="text-white/50">Card icon. Sign in with email, Google, or Apple. Global ID is that account: document, phone, liveness, then the short questionnaire.</p>
          </li>
          <li>
            <p className="font-semibold">2. Copy the Solana deposit address</p>
            <p className="text-white/50">It takes USDC or USDT. Anything else sent there does not credit. The 16 digits stay in Jupiter.</p>
          </li>
          <li>
            <p className="font-semibold">3. Phantom signs the send from here</p>
            <p className="text-white/50">{snap ? `${(snap.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0).toFixed(2)} USDC in this wallet.` : "Connect Phantom to send."}</p>
          </li>
        </ol>
        <a href="https://jup.ag" target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-semibold text-black">
          Open Jupiter
        </a>
        <div className="mt-3 flex gap-2">
          {[10, 25, 50].map((n) => (
            <button key={n} type="button" onClick={() => setJupUsd(n)} className={cn("min-h-10 flex-1 rounded-full text-sm", jupUsd === n ? "bg-white text-black" : "border border-white/15")}>
              ${n}
            </button>
          ))}
        </div>
        <input
          value={jupTo}
          onChange={(e) => setJupTo(e.target.value)}
          placeholder="Solana deposit address"
          className="mt-3 min-h-11 w-full rounded-full border border-white/10 bg-transparent px-4 text-sm outline-none"
        />
        <button
          type="button"
          disabled={jupBusy}
          onClick={() => {
            void (async () => {
              const to = jupTo.trim();
              if (!to) return toast.error("Paste the address Jupiter showed.");
              setJupBusy(true);
              try {
                const who = owner || (await connectPhantom());
                if (!owner) {
                  const kept = wallet.linkChain(who, "Phantom", "phantom");
                  if (!kept.ok && kept.error !== "Already linked.") throw new Error(kept.error || "The wallet did not stay.");
                }
                const done = await payUsdc({ owner: who, to, usd: jupUsd, memo: "Senda to Jupiter Card" });
                try { localStorage.setItem("senda.jup.card", to); } catch { /* the send still landed */ }
                toast.success(`Sent. ${done.signature.slice(0, 8)}…`);
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Phantom did not sign.");
              } finally {
                setJupBusy(false);
              }
            })();
          }}
          className="mt-3 min-h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-60"
        >
          {jupBusy ? "Waiting for Phantom…" : `Send $${jupUsd} USDC`}
        </button>
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
        <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Western Union · USDPT</p>
        <p className="mt-2 font-mono text-3xl tabular-nums">{(snap?.tokens.find((t) => t.mint === USDPT)?.ui ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}</p>
        <p className="mt-1 text-sm text-white/50">USDPT in this wallet. Their Visa is opened in the Western Union app. This row is the token, not that card.</p>
      </section>
      </>
      ) : null}
    </div>
  );
}

function walletCoins(snap: ChainWallet | null): SwapCoin[] {
  const rows: SwapCoin[] = [];
  if ((snap?.sol ?? 0) > 0) rows.push({ symbol: "SOL", name: "Solana", mint: SOL, decimals: 9, group: "Cash" });
  for (const token of snap?.tokens ?? []) {
    if (!(token.ui > 0)) continue;
    const known = swapCoin(token.mint);
    rows.push(known ?? { symbol: token.symbol, name: "Held here", mint: token.mint, decimals: token.decimals || 6, group: "Cash" });
  }
  return rows;
}

function SwapList({
  title,
  rows,
  find,
  balance,
  onPick,
}: {
  title: string;
  rows: SwapCoin[];
  find: string;
  balance: (mint: string) => number;
  onPick: (mint: string) => void;
}) {
  const needle = find.trim().toLowerCase();
  const shown = rows.filter((row) => !needle || row.symbol.toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle));
  if (!shown.length) return null;
  return (
    <div className="mb-3">
      <p className="px-2 py-1 text-[11px] tracking-[0.14em] text-white/40 uppercase">{title}</p>
      <ul>
        {shown.map((row) => {
          const held = balance(row.mint);
          return (
            <li key={`${title}-${row.mint}`}>
              <button type="button" onClick={() => onPick(row.mint)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl px-2 text-left hover:bg-white/5">
                <span className="flex min-w-0 items-center gap-3">
                  <MarkFace symbol={row.symbol} mint={row.mint} size={32} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{row.symbol}</span>
                    <span className="block truncate text-[11px] text-white/40">{row.name}</span>
                  </span>
                </span>
                <span className="font-mono text-xs tabular-nums text-white/70">{held > 0 ? held.toLocaleString("en-US", { maximumFractionDigits: 4 }) : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
