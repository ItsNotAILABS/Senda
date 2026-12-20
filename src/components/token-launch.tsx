import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  AuthorityType,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createInitializeMintInstruction,
  createMintToInstruction,
  createSetAuthorityInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { chainRpc, confirmSig, sendPartial } from "@/lib/phantom";
import { useWalletCtx } from "@/lib/wallet-context";
import { LaunchTape } from "@/components/launch-tape";
import { Link } from "@tanstack/react-router";
import { rememberLaunch, notePool, type LaunchKind } from "@/lib/launched";
import { openPool } from "@/lib/open-pool";
import { fillCurveBuy, fillCurveSell, fillPool, launchCurve, claimCurveFee } from "@/lib/launch-market";
import { LAUNCH_MODES, lockSeconds, type LaunchModeId } from "@/lib/launch-spec";
import { launchReceipt } from "@/lib/launch-receipt";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const CURVE_SUPPLY = 1_000_000_000;
const CURVE_SELL = 793_100_000;
const VA = 1_073_471_847.374405;
const VB = 30.050573465;

const KINDS = LAUNCH_MODES;

function spot(sold: number): number {
  const left = VA - sold;
  if (!(left > 0)) return 0;
  return (VA * VB) / (left * left);
}

export function TokenLaunch() {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [name, setName] = useState("Tide");
  const [ticker, setTicker] = useState("TIDE");
  const [supply, setSupply] = useState("100000000");
  const [kind, setKind] = useState<LaunchKind>("solo");
  const [days, setDays] = useState(0);
  const [buySol, setBuySol] = useState("0");
  const [seedPct, setSeedPct] = useState("20");
  const [seedQuote, setSeedQuote] = useState("25");
  const [poolId, setPoolId] = useState("");
  const [seeding, setSeeding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [minted, setMinted] = useState("");
  const [mintKind, setMintKind] = useState<LaunchKind>("solo");
  const [receipt, setReceipt] = useState("");

  const curve = useMemo(() => ({ open: spot(0), half: spot(CURVE_SELL / 2) }), []);
  const seed = useMemo(() => {
    const tokens = Number(supply);
    const pct = Number(seedPct);
    const quote = Number(seedQuote);
    const coins = tokens > 0 && pct > 0 ? (tokens * pct) / 100 : 0;
    const price = coins > 0 && quote > 0 ? quote / coins : 0;
    return { coins, quote, price };
  }, [supply, seedPct, seedQuote]);

  async function seedPool() {
    if (!owner || !minted) return toast.error("Mint first. The pool uses that coin.");
    const tokens = Math.floor(seed.coins);
    const quote = seed.quote;
    if (tokens < 1) return toast.error("Seed at least one token.");
    if (!(quote > 0)) return toast.error("Enter the USDC that goes into the pool.");
    const tokenRaw = (BigInt(tokens) * 1_000_000n).toString();
    const quoteRaw = BigInt(Math.round(quote * 1_000_000)).toString();
    if (quoteRaw === "0") return toast.error("That USDC amount is too small.");
    setSeeding(true);
    try {
      const opened = await openPool({ owner, mint: minted, quote: "usdc", tokenRaw, quoteRaw });
      notePool(minted, opened.poolId);
      setPoolId(opened.poolId);
      toast.success(`Pool is open. Buy swaps it. ${opened.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The pool was not opened.");
    } finally {
      setSeeding(false);
    }
  }

  async function mintUsdc() {
    if (!owner) return toast.error("Connect Phantom. It pays the rent on mainnet.");
    const tokens = Math.floor(Number(supply));
    if (!Number.isInteger(tokens) || tokens < 1_000 || tokens > 1_000_000_000) {
      return toast.error("Supply is 1,000 to 1,000,000,000 tokens.");
    }
    const clean = ticker.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9]{1,9}$/.test(clean)) return toast.error("Ticker is 2 to 10 letters.");
    setBusy(true);
    try {
      const payer = new PublicKey(owner);
      const mintKey = Keypair.generate();
      const lamports = Number(await chainRpc("getMinimumBalanceForRentExemption", [MINT_SIZE]));
      if (!(lamports > 0)) throw new Error("Rent did not come back. Nothing was minted.");
      const block = (await chainRpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } };
      const blockhash = block?.value?.blockhash;
      if (!blockhash) throw new Error("No blockhash. Nothing was minted.");
      const ata = getAssociatedTokenAddressSync(mintKey.publicKey, payer);
      const raw = BigInt(tokens) * 1_000_000n;
      const tx = new Transaction();
      tx.feePayer = payer;
      tx.recentBlockhash = blockhash;
      tx.add(
        SystemProgram.createAccount({
          fromPubkey: payer,
          newAccountPubkey: mintKey.publicKey,
          space: MINT_SIZE,
          lamports,
          programId: TOKEN_PROGRAM_ID,
        }),
        createInitializeMintInstruction(mintKey.publicKey, 6, payer, null),
        createAssociatedTokenAccountInstruction(payer, ata, payer, mintKey.publicKey),
        createMintToInstruction(mintKey.publicKey, ata, payer, raw),
        createSetAuthorityInstruction(mintKey.publicKey, payer, AuthorityType.MintTokens, null),
      );
      tx.partialSign(mintKey);
      const sig = await sendPartial(tx);
      await confirmSig(sig);
      const address = mintKey.publicKey.toBase58();
      const at = Date.now();
      const locked = lockSeconds(days);
      rememberLaunch({
        mint: address,
        symbol: clean,
        name: name.trim() || clean,
        supply: tokens,
        valuation: seed.price * tokens,
        at,
        kind: "usdc",
        market: "pool",
        lockSeconds: locked,
        receipt: launchReceipt({ mint: address, symbol: clean, kind: "usdc", lockSeconds: locked, at }),
      });
      setMinted(address);
      setMintKind("usdc");
      setReceipt(launchReceipt({ mint: address, symbol: clean, kind: "usdc", lockSeconds: locked, at }));
      setPoolId("");
      toast.success(`${clean} is minted. Open the USDC pool next. That pool is the market.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The mint was not created.");
    } finally {
      setBusy(false);
    }
  }

  async function launch() {
    if (kind === "usdc") return mintUsdc();
    if (!owner) return toast.error("Connect Phantom. It pays the rent on mainnet.");
    const clean = ticker.trim().toUpperCase();
    if (!/^[A-Z][A-Z0-9]{1,9}$/.test(clean)) return toast.error("Ticker is 2 to 10 letters.");
    const sol = kind === "fund" ? 0 : Number(buySol);
    if (kind === "sol" && !(sol >= 0.001)) return toast.error("A SOL pair buys at least 0.001 SOL in the launch signature.");
    if (kind === "solo" && buySol.trim() !== "" && buySol.trim() !== "0" && !(sol >= 0.001)) {
      return toast.error("Leave the buy at 0, or buy at least 0.001 SOL.");
    }
    if (sol > 5) return toast.error("The launch buy is at most 5 SOL.");
    const lamports = sol > 0 ? String(Math.round(sol * 1_000_000_000)) : "0";
    const locked = lockSeconds(days);
    setBusy(true);
    try {
      const opened = await launchCurve({ owner, name: name.trim() || clean, symbol: clean, buyLamports: lamports, lockSeconds: locked });
      const at = Date.now();
      const proof = launchReceipt({ mint: opened.mint, symbol: clean, kind, lockSeconds: locked, at });
      rememberLaunch({
        mint: opened.mint,
        symbol: clean,
        name: name.trim() || clean,
        supply: CURVE_SUPPLY,
        valuation: curve.open * CURVE_SUPPLY,
        at,
        kind,
        pool: opened.poolId,
        market: "curve",
        lockSeconds: locked,
        receipt: proof,
      });
      setMinted(opened.mint);
      setMintKind(kind);
      setPoolId(opened.poolId);
      setReceipt(proof);
      toast.success(`${clean} is on the curve. Buys spend SOL. ${opened.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The curve was not created.");
    } finally {
      setBusy(false);
    }
  }

  const onCurve = minted && mintKind !== "usdc";

  function pick(id: LaunchModeId) {
    setKind(id);
    if (id === "sol" && !(Number(buySol) > 0)) setBuySol("0.05");
    if (id === "solo" || id === "fund") setBuySol("0");
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
      <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Mainnet</p>
      <h2 className="mt-1 text-xl font-semibold">Launch the curve. It trades in that signature.</h2>
      <p className="mt-1 text-sm text-muted">
        Four launches. Solo, SOL pair, and Fund open a Raydium curve. USDC pair opens a pool you fund. A lockup on a curve is Raydium’s cliff and unlock. A lockup on the USDC pair is only a record here.
      </p>
      <div className="mt-3 flex flex-col gap-2 lg:hidden">
        {KINDS.map((row) => (
          <button key={row.id} type="button" onClick={() => pick(row.id)} className={`rounded-2xl border px-3 py-3 text-left ${kind === row.id ? "border-[#d6ff4a]" : "border-white/10"}`}>
            <span className="block text-base font-semibold">{row.name}</span>
            <span className="mt-1 block text-[13px] leading-snug text-white/55">{row.line}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 hidden gap-3 lg:grid lg:grid-cols-4">
        {KINDS.map((row) => (
          <button key={row.id} type="button" onClick={() => pick(row.id)} className={`rounded-2xl border px-3 py-3 text-left ${kind === row.id ? "border-[#d6ff4a]" : "border-white/10"}`}>
            <span className="block text-sm font-semibold">{row.name}</span>
            <span className="mt-1 block text-[12px] leading-snug text-white/55">{row.spec}</span>
          </button>
        ))}
      </div>
      <div className="mt-3 lg:hidden">
        <p className="text-[11px] tracking-[0.14em] text-white/40 uppercase">{KINDS.find((row) => row.id === kind)?.name}</p>
        <p className="mt-1 text-[13px] text-white/60">{KINDS.find((row) => row.id === kind)?.spec}</p>
      </div>
      <div className="mt-3">
        <p className="text-[11px] text-white/40">Lockup on this launch</p>
        <div className="mt-2 flex gap-2">
          {[0, 1, 7, 30].map((n) => (
            <button key={n} type="button" onClick={() => setDays(n)} className={days === n ? "h-11 flex-1 rounded-full bg-white text-sm font-semibold text-black" : "h-11 flex-1 rounded-full border border-white/15 text-sm font-semibold"}>
              {n === 0 ? "None" : `${n}d`}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
        <input value={ticker} onChange={(event) => setTicker(event.target.value.toUpperCase())} placeholder="Ticker" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
      </div>
      {kind === "usdc" ? (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <input value={supply} onChange={(event) => setSupply(event.target.value)} inputMode="numeric" placeholder="Supply" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
            <input value={seedPct} onChange={(event) => setSeedPct(event.target.value)} inputMode="decimal" placeholder="% of supply in the pool" className="h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
            <input value={seedQuote} onChange={(event) => setSeedQuote(event.target.value)} inputMode="decimal" placeholder="USDC in the pool" className="col-span-2 h-12 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          </div>
          <p className="mt-2 font-mono text-[11px] text-white/40">Quote {USDC}</p>
          <p className="mt-2 font-mono text-xs text-white/70">
            Pool price {seed.price ? seed.price.toFixed(8) : "—"} USDC if you seed {seed.coins ? seed.coins.toLocaleString("en-US") : "—"} tokens against {seed.quote || "—"} USDC.
          </p>
        </>
      ) : (
        <>
          <div className="mt-3 rounded-2xl border border-white/10 px-3 py-3 font-mono text-xs text-white/70">
            <p>Supply {CURVE_SUPPLY.toLocaleString("en-US")}</p>
            <p className="mt-1">{CURVE_SELL.toLocaleString("en-US")} sell along the curve. Then it graduates into a Raydium pool at 85 SOL.</p>
            <p className="mt-1">Open {curve.open.toExponential(3)} SOL</p>
            <p className="mt-1">At half sold {curve.half.toExponential(3)} SOL</p>
          </div>
          <input
            value={buySol}
            onChange={(event) => setBuySol(event.target.value)}
            inputMode="decimal"
            disabled={kind === "fund"}
            placeholder={kind === "fund" ? "No seed on a fund" : kind === "solo" ? "SOL to buy now, or 0" : "SOL to buy in the launch"}
            className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none disabled:opacity-40"
          />
        </>
      )}
      <button type="button" disabled={busy} onClick={() => void launch()} className="mt-3 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
        {busy ? "Waiting on Phantom" : kind === "usdc" ? "Mint the USDC pair" : kind === "fund" ? "Open the fund curve" : kind === "sol" ? "Launch and buy" : "Launch the curve"}
      </button>
      {minted ? (
        <div className="mt-3">
          <p className="break-all font-mono text-[11px] text-[#d6ff4a]">{minted}</p>
          {onCurve ? (
            <CurveBook mint={minted} symbol={ticker.trim().toUpperCase() || "TOKEN"} fund={mintKind === "fund"} />
          ) : (
            <>
              <p className="mt-2 text-xs text-white/50">The mint is in the wallet. The pool deposits the seed and about 0.2 SOL of rent. After it lands, buy and sell swap that pool.</p>
              <button type="button" disabled={seeding || Boolean(poolId)} onClick={() => void seedPool()} className="mt-3 h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">
                {poolId ? "Pool is open" : seeding ? "Waiting on Phantom" : "Open the USDC pool"}
              </button>
              {poolId ? <PoolBook mint={minted} poolId={poolId} symbol={ticker.trim().toUpperCase() || "TOKEN"} /> : null}
            </>
          )}
          <Link to="/invest" search={{ desk: "tape", find: minted }} className="mt-3 inline-flex min-h-11 items-center rounded-full border border-white/15 px-4 text-sm font-semibold">
            Open {ticker.trim().toUpperCase() || "it"} on the tape
          </Link>
          {receipt ? <p className="mt-2 break-all font-mono text-[11px] text-white/45">Receipt {receipt}</p> : null}
        </div>
      ) : null}
      <LaunchTape />
    </section>
  );
}

function CurveBook({ mint, symbol, fund }: { mint: string; symbol: string; fund?: boolean }) {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [sol, setSol] = useState("0.05");
  const [tokens, setTokens] = useState("1000");
  const [busy, setBusy] = useState("");

  async function buy() {
    if (!owner) return toast.error("Connect Phantom.");
    const n = Number(sol);
    if (!(n >= 0.001) || n > 5) return toast.error("A curve buy is 0.001 to 5 SOL.");
    setBusy("buy");
    try {
      const sig = await fillCurveBuy({ owner, mint, sol: n, symbol });
      toast.success(`Bought ${symbol}. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The curve buy did not send.");
    } finally {
      setBusy("");
    }
  }

  async function sell() {
    if (!owner) return toast.error("Connect Phantom.");
    const n = Math.floor(Number(tokens));
    if (!Number.isInteger(n) || n < 1) return toast.error("Enter how many tokens to sell.");
    setBusy("sell");
    try {
      const sig = await fillCurveSell({ owner, mint, tokenUi: n, symbol });
      toast.success(`Sold ${symbol}. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The curve sell did not send.");
    } finally {
      setBusy("");
    }
  }

  async function claim() {
    if (!owner) return toast.error("Connect Phantom.");
    setBusy("claim");
    try {
      const sig = await claimCurveFee({ owner });
      toast.success(`Fees claimed. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No creator fee was claimed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-white/10 px-3 py-3">
      <p className="text-xs leading-relaxed text-white/60">Buy and sell ask Jupiter, Ultra, Raydium, DFlow, and this curve. The wallet signs the one that returns the most.</p>
      <div className="mt-2 flex gap-2">
        <input value={sol} onChange={(event) => setSol(event.target.value)} inputMode="decimal" className="h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" aria-label="SOL to buy" />
        <button type="button" disabled={Boolean(busy)} onClick={() => void buy()} className="h-12 shrink-0 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">
          {busy === "buy" ? "Waiting" : "Buy"}
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <input value={tokens} onChange={(event) => setTokens(event.target.value)} inputMode="numeric" className="h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" aria-label="Tokens to sell" />
        <button type="button" disabled={Boolean(busy)} onClick={() => void sell()} className="h-12 shrink-0 rounded-full border border-white/15 px-4 text-sm font-semibold disabled:opacity-40">
          {busy === "sell" ? "Waiting" : "Sell"}
        </button>
      </div>
      {fund ? (
        <button type="button" disabled={Boolean(busy)} onClick={() => void claim()} className="mt-2 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
          {busy === "claim" ? "Waiting on Phantom" : "Claim curve fees to this wallet"}
        </button>
      ) : null}
    </div>
  );
}

function PoolBook({ mint, poolId, symbol }: { mint: string; poolId: string; symbol: string }) {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [usdc, setUsdc] = useState("5");
  const [tokens, setTokens] = useState("1000");
  const [busy, setBusy] = useState("");

  async function buy() {
    if (!owner) return toast.error("Connect Phantom.");
    const n = Number(usdc);
    if (!(n > 0)) return toast.error("Enter the USDC to swap.");
    setBusy("buy");
    try {
      const sig = await fillPool({ owner, mint, side: "buy", usd: n, symbol });
      toast.success(`Bought ${symbol}. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The pool buy did not send.");
    } finally {
      setBusy("");
    }
  }

  async function sell() {
    if (!owner) return toast.error("Connect Phantom.");
    const n = Math.floor(Number(tokens));
    if (!Number.isInteger(n) || n < 1) return toast.error("Enter how many tokens to sell.");
    setBusy("sell");
    try {
      const sig = await fillPool({ owner, mint, side: "sell", tokenUi: n, symbol });
      toast.success(`Sold ${symbol}. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The pool sell did not send.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="mt-3 rounded-2xl border border-white/10 px-3 py-3">
      <p className="break-all font-mono text-[11px] text-white/50">{poolId}</p>
      <p className="mt-2 text-xs leading-relaxed text-white/60">Buy and sell ask Jupiter, Ultra, Raydium, DFlow, and this pool. The wallet signs the one that returns the most.</p>
      <div className="mt-2 flex gap-2">
        <input value={usdc} onChange={(event) => setUsdc(event.target.value)} inputMode="decimal" className="h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" aria-label="USDC to buy" />
        <button type="button" disabled={Boolean(busy)} onClick={() => void buy()} className="h-12 shrink-0 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">
          {busy === "buy" ? "Waiting" : "Buy"}
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <input value={tokens} onChange={(event) => setTokens(event.target.value)} inputMode="numeric" className="h-12 min-w-0 flex-1 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" aria-label="Tokens to sell" />
        <button type="button" disabled={Boolean(busy)} onClick={() => void sell()} className="h-12 shrink-0 rounded-full border border-white/15 px-4 text-sm font-semibold disabled:opacity-40">
          {busy === "sell" ? "Waiting" : "Sell"}
        </button>
      </div>
    </div>
  );
}
