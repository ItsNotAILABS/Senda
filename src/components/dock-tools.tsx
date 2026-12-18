import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { claimRecords, readClaim, readShot, settleWitness, takeClaim, type BearRead, type ClaimRecord } from "@/lib/bear-run";
import { tapeNow } from "@/lib/live-tape";
import { connectPhantom, liveSolAddress, pickOwner } from "@/lib/phantom";
import { asSolanaAddress, formatSol, scanExcess, withdrawExcess, type ExcessRent } from "@/lib/rent-scan";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { leadName } from "@/lib/wallets";

const SOL = "So11111111111111111111111111111111111111112";

function solOwner(links: Array<{ kind?: string; address?: string }>): string {
  const live = asSolanaAddress(liveSolAddress());
  if (live) return live;
  const linked = links.find((row) => (row.kind === "phantom" || row.kind === "solana") && row.address)?.address ?? "";
  return asSolanaAddress(linked) || asSolanaAddress(pickOwner(links));
}

async function solUsd(): Promise<number> {
  const cached = tapeNow().find((row) => row.symbol === "SOL" && (row.price || 0) > 20)?.price || 0;
  try {
    const res = await fetch(`https://lite-api.jup.ag/price/v3?ids=${SOL}`, { headers: { accept: "application/json" } });
    if (!res.ok) return cached;
    const body = (await res.json()) as Record<string, { usdPrice?: number }>;
    const px = Number(body[SOL]?.usdPrice) || 0;
    return px > 0 ? px : cached;
  } catch {
    return cached;
  }
}

function dollars(n: number): string {
  if (!(n > 0)) return "$0.00";
  if (n >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (n >= 0.01) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

function SolCoin() {
  return (
    <div className="sol-stage" aria-hidden>
      <div>
        <div className="sol-coin is-mark">
          <span className="sol-face sol-mark"><img src="/sol.svg" alt="" /></span>
          <span className="sol-face sol-mark sol-back"><img src="/sol.svg" alt="" /></span>
        </div>
        <span className="sol-shadow" />
      </div>
    </div>
  );
}
function CountUsd({ usd }: { usd: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 980);
      const eased = 1 - (1 - t) ** 3;
      setN(usd * eased);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [usd]);
  return <>{dollars(n)}</>;
}

function ReclaimBurst({ sol, usd, onDone }: { sol: number; usd: number; onDone: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(id);
  }, [onDone]);
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 px-4 pb-[max(7.5rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-4" role="dialog" onClick={onDone}>
      <div className="reclaim-pop relative w-full max-w-sm overflow-hidden rounded-[28px] bg-[#10140a] px-5 py-6 text-center" onClick={(event) => event.stopPropagation()}>
        <span className="reclaim-ring pointer-events-none absolute top-6 left-1/2 size-28 -translate-x-1/2 rounded-full border border-[#d6ff4a]/40" />
        <SolCoin />
        <p className="relative -mt-2 font-mono text-5xl font-semibold tracking-tight text-white tabular-nums">
          <CountUsd usd={usd} />
          <span className="reclaim-shine pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
        </p>
        <p className="mt-1 text-[11px] tracking-[0.18em] text-[#d6ff4a] uppercase">Back in the wallet</p>
        <p className="mt-1 font-mono text-sm text-white/55">{formatSol(Math.round(sol * 1_000_000_000))} reclaimed</p>
        <p className="mt-3 text-xs text-white/40">The tokens stayed. The accounts stayed open. This is only the rent that was sitting above the floor.</p>
        <button type="button" onClick={onDone} className="mt-5 min-h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#10140a]">
          Done
        </button>
      </div>
    </div>,
    document.body,
  );
}

function BearWrote({ usd, signature, onDone }: { usd: number; signature: string; onDone: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 px-4 pb-[max(7.5rem,env(safe-area-inset-bottom))] sm:items-center sm:pb-4" role="dialog" onClick={onDone}>
      <div className="reclaim-pop relative w-full max-w-sm overflow-hidden rounded-[28px] bg-[#10140a] px-5 py-6 text-center" onClick={(event) => event.stopPropagation()}>
        <span className="reclaim-ring pointer-events-none absolute top-6 left-1/2 size-28 -translate-x-1/2 rounded-full border border-[#d6ff4a]/40" />
        <p className="relative font-mono text-5xl font-semibold tracking-tight text-white tabular-nums">
          <CountUsd usd={usd} />
        </p>
        <p className="mt-1 text-[11px] tracking-[0.18em] text-[#d6ff4a] uppercase">In the wallet</p>
        <p className="mt-3 text-xs text-white/50">The code signed. The wallet received it.</p>
        <p className="mt-3 break-all font-mono text-[11px] leading-relaxed text-white/70">{signature}</p>
        <button type="button" onClick={() => void navigator.clipboard.writeText(signature)} className="mt-4 min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-white">Copy the transaction</button>
        <button type="button" onClick={onDone} className="mt-2 min-h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-[#10140a]">Done</button>
      </div>
    </div>,
    document.body,
  );
}
type ReclaimState = {
  toggle: () => void;
  rows: ExcessRent[] | null;
  excess: number;
  px: number;
};

const ReclaimCtx = createContext<ReclaimState | null>(null);

export function ReclaimHost({ children }: { children: ReactNode }) {
  const { w } = useWallet();
  const owner = solOwner(w.links);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ExcessRent[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState<{ sol: number; usd: number } | null>(null);
  const [saved, setSaved] = useState(false);
  const [px, setPx] = useState(0);

  useEffect(() => {
    setSaved(window.matchMedia("(display-mode: standalone)").matches);
  }, []);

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

  const [lane, setLane] = useState<"rent" | "bear">("rent");
  const [paste, setPaste] = useState("");
  const [bearNote, setBearNote] = useState("");
  const [held, setHeld] = useState<BearRead | null>(null);
  const [step, setStep] = useState<"read" | "cover" | "write" | "confirm" | "">("");
  const [heldLine, setHeldLine] = useState("");
  const [heldUsd, setHeldUsd] = useState(0);
  const [reading, setReading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [wrote, setWrote] = useState<{ usd: number; signature: string } | null>(null);
  const [way, setWay] = useState<"link" | "code" | "image">("link");
  const [book, setBook] = useState<ClaimRecord[]>([]);
  const [inflight, setInflight] = useState<{ address: string; signature: string; to: string; at: number } | null>(null);

  function heldWords(read: BearRead): string {
    if (read.unread) return "Still on this sheet. The chain did not answer.";
    if (read.settled) return "Claimed.";
    return read.holds || "Empty. Nothing to move.";
  }

  async function showRead(read: BearRead) {
    const pending = inflight && inflight.address === read.bearer.address ? inflight : null;
    if (pending && !read.settled) {
      const witness = await settleWitness(pending.signature);
      if (witness === "failed") {
        setInflight(null);
        setHeld(read);
        setHeldUsd(read.usd);
        setHeldLine(heldWords(read));
        setStep("cover");
        setBearNote("The chain rejected it. Nothing is in the wallet.");
        return;
      }
      const face = { signature: pending.signature, to: pending.to, at: pending.at };
      setHeld({
        ...read,
        settled: face,
        coverOk: false,
        unread: false,
        cover: witness === "final" ? "This ticket has already been claimed." : "Sent. Still confirming. Do not send it again.",
      });
      setHeldUsd(read.usd);
      setHeldLine(witness === "final" ? "Claimed." : "Still confirming. Do not send it again.");
      setStep("confirm");
      setBearNote(witness === "final" ? "" : "Sent. Still confirming. The ticket stays on this sheet.");
      if (witness === "final") setInflight(null);
      return;
    }
    if (read.settled) setInflight(null);
    setHeld(read);
    setHeldUsd(read.usd);
    setHeldLine(heldWords(read));
    setStep("cover");
    if (read.unread || !read.holds) setBearNote(read.cover);
    else if (!read.coverOk) setBearNote(read.cover);
    else setBearNote("");
  }

  useEffect(() => {
    let live = true;
    solUsd().then((n) => {
      if (live && n > 0) setPx(n);
    });
    return () => {
      live = false;
    };
  }, [owner]);

  const excess = (rows ?? []).reduce((sum, row) => sum + row.excess, 0);
  const usd = (excess / 1_000_000_000) * px;

  async function reclaim() {
    if (!owner || busy || !rows?.length) return;
    const took = excess;
    setBusy(true);
    setNote(`${leadName()} has to sign. The tokens stay. The account stays open.`);
    try {
      const signature = await withdrawExcess(owner, rows.map((row) => row.pubkey));
      const next = await scanExcess(owner);
      setRows(next);
      const sol = took / 1_000_000_000;
      const px = await solUsd();
      setOpen(false);
      setBurst({ sol, usd: sol * px });
      setNote(next.length ? `Sent ${signature.slice(0, 8)}…. ${next.length} still above the floor.` : `Sent ${signature.slice(0, 8)}….`);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Did not reclaim.");
    } finally {
      setBusy(false);
    }
  }

  async function dropShot(file: File | undefined) {
    if (!file) return;
    setReading(true);
    setBearNote("");
    setStep("read");
    setHeld(null);
    try {
      const text = await readShot(file);
      setPaste(text);
      const read = await readClaim(text);
      await showRead(read);
    } catch (error) {
      setHeld(null);
      setStep("");
      setBearNote(error instanceof Error ? error.message : "That image did not read.");
    } finally {
      setReading(false);
    }
  }

  async function readBear() {
    setReading(true);
    setBearNote("");
    setStep("read");
    setHeld(null);
    try {
      const read = await readClaim(paste);
      await showRead(read);
    } catch (error) {
      setHeld(null);
      setStep("");
      setBearNote(error instanceof Error ? error.message : "The code did not read.");
    } finally {
      setReading(false);
    }
  }

  async function takeBear() {
    if (!held || claiming) return;
    setClaiming(true);
    setBearNote("");
    setStep("write");
    try {
      const who = liveSolAddress() || owner || (await connectPhantom());
      if (!who) throw new Error("Connect the wallet that should receive it.");
      const wrote = await takeClaim(held, who);
      setStep("confirm");
      const face = { signature: wrote.signature, to: wrote.to || who, at: Date.now() };
      if (wrote.lost || wrote.witness === "final") {
        setInflight(null);
        setHeld({ ...held, settled: face, holds: "", coverOk: false, cover: "This ticket has already been claimed." });
        setBearNote(wrote.lost ? "The first claim paid. There is nothing left on this link." : "");
        setBook(claimRecords());
        return;
      }
      setInflight({ address: held.bearer.address, signature: wrote.signature, to: wrote.to || who, at: face.at });
      setHeld({ ...held, settled: face, holds: "", coverOk: false, cover: "Sent. Still confirming. Do not send it again." });
      setBearNote("Sent. Still confirming. The ticket stays on this sheet.");
    } catch (error) {
      setStep("cover");
      setBearNote(error instanceof Error ? error.message : "The claim did not send.");
    } finally {
      setClaiming(false);
    }
  }

  return (
    <ReclaimCtx.Provider value={{ toggle: () => setOpen((on) => !on), rows, excess, px }}>
      {children}
      {open && typeof document !== "undefined"
        ? createPortal(
        <div className="reclaim-sheet fixed inset-x-3 z-[80] max-h-[70vh] overflow-y-auto rounded-[28px] p-4 bottom-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-[#d7e36a] uppercase">Reclaim</p>
            <button type="button" onClick={() => setOpen(false)} className="text-xs text-white/50">Close</button>
          </div>
          {lane === "bear" ? (
            <div>
              <button type="button" onClick={() => { setLane("rent"); setHeld(null); }} className="text-xs text-white/50">← Reclaim</button>
              <p className="mt-3 text-center text-sm leading-relaxed text-white/70">Three ways in. One transaction out. The code signs. This wallet receives it.</p>
              <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-black/40 p-1">
                {([["link", "Link"], ["code", "Code"], ["image", "Image"]] as const).map(([id, label]) => (
                  <button key={id} type="button" onClick={() => setWay(id)} className={`h-9 rounded-full text-xs font-semibold ${way === id ? "bg-[#d7e36a] text-black" : "text-white/60"}`}>{label}</button>
                ))}
              </div>
              {way === "image" ? (
                <label
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void dropShot(event.dataTransfer.files?.[0]);
                  }}
                  className="mt-3 flex min-h-28 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 px-3 text-center"
                >
                  <span className="text-sm font-semibold">Drop the screenshot</span>
                  <span className="mt-1 text-xs text-white/45">The white square on the card is the claim.</span>
                  <input type="file" accept="image/*" className="sr-only" onChange={(event) => void dropShot(event.target.files?.[0])} />
                </label>
              ) : (
                <textarea value={paste} onChange={(event) => setPaste(event.target.value)} placeholder={way === "link" ? "Paste the link" : "Paste the code"} rows={4} className="mt-3 w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs outline-none" />
              )}
              <ol className="mt-3 space-y-1 text-xs text-white/45">
                <li className={step === "read" ? "text-[#d7e36a]" : ""}>1. Read what the code holds</li>
                <li className={step === "cover" ? "text-[#d7e36a]" : ""}>2. Check the SOL in the code can open the account</li>
                <li className={step === "write" ? "text-[#d7e36a]" : ""}>3. The code writes the transaction</li>
                <li className={step === "confirm" ? "text-[#d7e36a]" : ""}>4. Wait until the chain confirms it</li>
              </ol>
              {held?.settled ? (
                <div className="mt-3 rounded-2xl border border-white/10 px-3 py-3">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-[#ffb4a2]">{held.cover.startsWith("Sent. Still") ? "STILL CONFIRMING" : "ALREADY CLAIMED"}</p>
                  <p className="mt-2 text-xs leading-relaxed text-white/55">{held.cover.startsWith("Sent. Still") ? "Sent once. The chain has not finished. Do not send it again." : "A bearer ticket pays the first claim. This one has paid. There is nothing left on this link."}</p>
                  <p className="mt-2 break-all font-mono text-[10px] text-white/40">{held.bearer.address}</p>
                  <a className="mt-2 block break-all font-mono text-[11px] text-[#d7e36a]" href={`https://solscan.io/tx/${held.settled.signature}`} target="_blank" rel="noreferrer">{held.settled.signature.slice(0, 8)}…{held.settled.signature.slice(-8)}</a>
                  {held.settled.to ? <p className="mt-1 font-mono text-[11px] text-white/70">Into {held.settled.to.slice(0, 4)}…{held.settled.to.slice(-4)}</p> : null}
                  <p className="mt-1 text-[11px] text-white/40">{new Date(held.settled.at).toLocaleString()}</p>
                </div>
              ) : held ? (
                <div className="mt-3 text-center">
                  <p className="font-mono text-2xl text-[#d7e36a]">{heldLine}</p>
                  <p className="mt-1 break-all font-mono text-[10px] text-white/35">{held.bearer.address}</p>
                  <p className="mt-1 text-xs text-white/50">{held.cover}</p>
                  {owner ? <p className="mt-1 font-mono text-[10px] text-white/40">Into {owner.slice(0, 4)}…{owner.slice(-4)}</p> : null}
                </div>
              ) : null}
              {bearNote ? <p className="mt-2 text-center text-xs text-[#ff8d9a]">{bearNote}</p> : null}
              <button type="button" disabled={reading} onClick={() => void readBear()} className="mt-3 min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-white disabled:opacity-40">{reading ? "Reading…" : held?.unread ? "Retry the read" : "Read it"}</button>
              <button type="button" disabled={!held || claiming || Boolean(held.settled) || held.unread || !held.holds || !held.coverOk || inflight?.address === held.bearer.address} onClick={() => void takeBear()} className="mt-2 min-h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">{claiming ? "Writing the transaction…" : held?.settled ? (held.cover.startsWith("Sent. Still") ? "Confirming" : "Claimed") : owner ? "Take it into this wallet" : "Connect and take it"}</button>
              {book.length ? (
                <ul className="mt-3 space-y-1">
                  {book.slice(0, 3).map((row) => (
                    <li key={row.signature} className="rounded-xl bg-black/30 px-3 py-2">
                      <p className="font-mono text-[11px] text-white/70">{row.holds} · {row.confirmed ? "confirmed" : "submitted"}</p>
                      <p className="mt-1 break-all font-mono text-[10px] text-white/35">{row.signature}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : (
          <>
          <SolCoin />
          <p className="-mt-1 text-center font-mono text-3xl font-semibold tracking-tight tabular-nums">{excess > 0 ? formatSol(excess) : "0"} <span className="text-base font-medium text-white/45">SOL</span></p>
          <p className="mt-1 text-center font-mono text-lg text-[#d7e36a] tabular-nums">{px > 0 ? dollars(usd) : "—"}</p>
          <p className="mt-1 text-center text-[11px] tracking-[0.16em] text-white/40 uppercase">Above the rent floor</p>
          <p className="mt-3 text-center text-xs leading-relaxed text-white/50">
            The chain quotes the floor. This returns only what sits above it. The tokens stay. The account stays open.
          </p>
          <ul className="mt-3 space-y-1">
            {(rows ?? []).slice(0, 4).map((row) => (
              <li key={row.pubkey} className="flex items-baseline justify-between gap-2 rounded-xl bg-black/30 px-3 py-2 text-xs">
                <span className="font-mono text-white/45">{row.mint.slice(0, 4)}…{row.mint.slice(-4)}</span>
                <span className="font-mono">{formatSol(row.excess)} SOL{px > 0 ? ` · ${dollars((row.excess / 1_000_000_000) * px)}` : ""}</span>
              </li>
            ))}
          </ul>
          {!owner ? <p className="mt-2 text-xs text-white/45">Connect a Solana wallet first.</p> : null}
          {owner && rows && rows.length === 0 ? <p className="mt-2 text-xs text-white/45">Nothing on these accounts sits above the live floor.</p> : null}
          {note ? <p className="mt-2 text-center text-xs text-white/70">{note}</p> : null}
          {saved ? (
            <button type="button" onClick={() => window.open(window.location.href, "_blank", "noopener")} className="mt-3 min-h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-white">
              Open in the browser to sign
            </button>
          ) : null}
          <button type="button" disabled={!rows?.length || busy} onClick={() => void reclaim()} className="mt-3 min-h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] disabled:opacity-40">
            {busy ? "Waiting for the wallet…" : "Sign reclaim"}
          </button>
          <button type="button" onClick={() => { setBook(claimRecords()); setLane("bear"); }} className="mt-2 flex min-h-14 w-full items-center justify-between rounded-2xl border border-white/10 px-3 text-left">
            <span>
              <span className="block text-sm font-semibold">Bearer</span>
              <span className="block text-xs text-white/45">A code the link did not open</span>
            </span>
            <span className="text-[#d7e36a]">→</span>
          </button>
          </>
          )}
        </div>,
        document.body,
      ) : null}
      {burst && typeof document !== "undefined" ? <ReclaimBurst sol={burst.sol} usd={burst.usd} onDone={() => setBurst(null)} /> : null}
      {wrote && typeof document !== "undefined" ? <BearWrote usd={wrote.usd} signature={wrote.signature} onDone={() => setWrote(null)} /> : null}
    </ReclaimCtx.Provider>
  );
}

export function ReclaimButton({ className }: { className?: string }) {
  const ctx = useContext(ReclaimCtx);
  if (!ctx) return null;
  const amount = ctx.rows ? (ctx.excess > 0 ? formatSol(ctx.excess) : "0") : "…";
  const usd = ctx.px > 0 && ctx.excess > 0 ? dollars((ctx.excess / 1_000_000_000) * ctx.px) : "";
  return (
    <button type="button" onClick={ctx.toggle} className={className ?? "glass-dark flex size-12 shrink-0 flex-col items-center justify-center rounded-full text-[10px] font-semibold"}>
      <span>Reclaim</span>
      <span className="font-mono text-[8px] leading-tight text-[#d7e36a]">{usd || amount}</span>
      {usd ? <span className="font-mono text-[7px] leading-none text-white/45">{amount}</span> : null}
    </button>
  );
}