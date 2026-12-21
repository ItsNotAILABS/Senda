import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PayQr } from "@/components/pay-qr";
import { bearBag, bearerSol, claimCover, payBear, releaseBear, splitBear, type BearPiece } from "@/lib/bear";
import { settledClaim, settleWitness, type Settled } from "@/lib/bear-run";
import { readBearer, openBearer, bearerToken, type Bearer } from "@/lib/bear-link";
import { agreeBearer, bearerAgreed } from "@/lib/bearer-terms";
import { baseAccount, baseUsdc, bridgeClaim, cashOut } from "@/lib/peer-cash";
import { explainPayment } from "@/lib/payment-error";
import { connectPhantom, liveSolAddress } from "@/lib/phantom";
import { BearerGate } from "@/components/bearer-gate";

export function BearerView({ seed }: { seed?: string }) {
  const [bearer, setBearer] = useState<Bearer | null>(null);
  const [missing, setMissing] = useState(false);
  const [pieces, setPieces] = useState<BearPiece[]>([]);
  const [usd, setUsd] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [to, setTo] = useState("");
  const [part, setPart] = useState("");
  const [child, setChild] = useState("");
  const [busy, setBusy] = useState(false);
  const [pass, setPass] = useState(false);
  const [href, setHref] = useState("");
  const [miss, setMiss] = useState("");
  const [landed, setLanded] = useState("");
  const [claimed, setClaimed] = useState<Settled | null>(null);
  const [claimLine, setClaimLine] = useState("");
  const [cover, setCover] = useState("");
  const [covered, setCovered] = useState(false);
  const [gate, setGate] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [cashRail, setCashRail] = useState("venmo");
  const [cashWho, setCashWho] = useState("");
  const [cashLine, setCashLine] = useState("");

  function guard(run: () => void) {
    if (bearerAgreed()) {
      run();
      return;
    }
    setPending(() => run);
    setGate(true);
  }

  function load(opened: Bearer) {
    setUsd(null);
    setSol(null);
    setPieces([]);
    setMiss("");
    void bearBag(opened.address).then(async (bag) => {
      setPieces(bag);
      setUsd(bag.find((row) => row.symbol === "USDC")?.ui ?? 0);
      if (!bag.length) {
        const settled = await settledClaim(opened.address);
        if (settled) {
          setClaimed(settled);
          setClaimLine("This ticket has already been claimed. There is nothing left on this link.");
        }
      }
    }).catch(() => {
      setUsd(null);
      setMiss("The chain did not answer. This ticket stays on the page. Retry the read.");
    });
    void bearerSol(opened.address).then(setSol).catch(() => setSol(null));
    void claimCover(opened.address).then((row) => {
      setCover(row.line);
      setCovered(row.ok);
    }).catch(() => {
      setCover("The code could not be read. Nothing moved.");
      setCovered(false);
    });
  }

  useEffect(() => {
    const open = () => {
      const opened = seed ? openBearer(decodeURIComponent(seed)) : readBearer(window.location.hash);
      setBearer(opened);
      setMissing(!opened);
      setHref(opened ? `${window.location.origin}/c/${bearerToken(opened.secret, opened.label)}` : "");
      if (opened) load(opened);
    if (opened?.label?.includes(":")) {
      const cut = opened.label.indexOf(":");
      setCashRail(opened.label.slice(0, cut).toLowerCase());
      setCashWho(opened.label.slice(cut + 1));
    }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [seed]);

  async function payPart() {
    guard(() => void payPartNow());
  }

  async function payPartNow() {
    if (!bearer) return;
    setBusy(true);
    try {
      const signature = await payBear({ secret: bearer.secret, to, usd: Number(part) });
      toast.success(`Paid ${part}. ${signature.slice(0, 8)}… The rest stayed in this code.`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function split() {
    guard(() => void splitNow());
  }

  async function splitNow() {
    if (!bearer) return;
    setBusy(true);
    setChild("");
    try {
      const made = await splitBear({ secret: bearer.secret, usd: Number(part), label: bearer.label });
      setChild(`${window.location.origin}${made.link}`);
      toast.success(`Split. ${made.signature.slice(0, 8)}… Hand the new code. It is not saved.`);
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function cashNow() {
    guard(() => void cashRun());
  }

  async function cashRun() {
    if (!bearer || !(usd && usd > 0)) return;
    if (cashWho.trim().length < 2) {
      toast.error("Enter the handle that should get the cash.");
      return;
    }
    setBusy(true);
    try {
      const base = await baseAccount();
      let have = await baseUsdc(base);
      if (have + 0.05 < usd) {
        setCashLine("The code is signing. USDC is leaving Solana for your Base wallet.");
        const sig = await bridgeClaim({ secret: bearer.secret, from: bearer.address, usd, to: base });
        setCashLine(`On the way. ${sig.slice(0, 8)}… Waiting until Base can cash it out.`);
        for (let i = 0; i < 20; i += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 8000));
          have = await baseUsdc(base);
          if (have + 0.05 >= usd) break;
        }
      }
      if (have + 0.05 < usd) {
        throw new Error("It left this code and has not landed on Base yet. Press cash out again. It is not lost.");
      }
      const currency = cashRail === "monzo" ? "GBP" : cashRail === "upi" ? "INR" : cashRail === "alipay" ? "CNY" : "USD";
      const done = await cashOut({ usd: Math.min(usd, Math.floor(have * 100) / 100), platform: cashRail, payee: cashWho.trim(), currency });
      setCashLine(`Escrow is open. A buyer pays ${cashWho.trim()} on ${cashRail}. ${done.depositId}`);
      toast.success("Cash-out is open.");
      load(bearer);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function redeem() {
    guard(() => void redeemNow());
  }

  async function redeemNow() {
    if (!bearer) return;
    setBusy(true);
    try {
      const who = to.trim() || liveSolAddress() || (await connectPhantom());
      setTo(who);
      const signature = await releaseBear({ secret: bearer.secret, to: who, allowWallet: true });
      const witness = await settleWitness(signature);
      if (witness === "failed") {
        const prior = await settledClaim(bearer.address);
        if (prior && prior.signature !== signature) {
          setClaimed(prior);
          setClaimLine("This ticket has already been claimed. The first claim paid. There is nothing left on this link.");
          return;
        }
        throw new Error("The chain rejected it. Nothing is in the wallet.");
      }
      setClaimed({ signature, to: who, at: Date.now() });
      setClaimLine(witness === "final" ? "This ticket has paid." : "Sent. Still confirming. Do not send it again.");
      if (witness === "final") setUsd(0);
    } catch (error) {
      const prior = bearer ? await settledClaim(bearer.address) : null;
      if (prior) {
        setClaimed(prior);
        setClaimLine("This ticket has already been claimed. The first claim paid. There is nothing left on this link.");
        return;
      }
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  async function toAddress() {
    guard(() => void addressNow());
  }

  async function addressNow() {
    if (!bearer) return;
    setBusy(true);
    try {
      const signature = await releaseBear({ secret: bearer.secret, to, allowWallet: false });
      const witness = await settleWitness(signature);
      if (witness === "failed") {
        const prior = await settledClaim(bearer.address);
        if (prior && prior.signature !== signature) {
          setClaimed(prior);
          setClaimLine("This ticket has already been claimed. The first claim paid. There is nothing left on this link.");
          return;
        }
        throw new Error("The chain rejected it. Nothing is in the wallet.");
      }
      setClaimed({ signature, to, at: Date.now() });
      setClaimLine(witness === "final" ? "Sent to that address." : "Sent. Still confirming. Do not send it again.");
      if (witness === "final") setUsd(0);
    } catch (error) {
      const prior = bearer ? await settledClaim(bearer.address) : null;
      if (prior) {
        setClaimed(prior);
        setClaimLine("This ticket has already been claimed. The first claim paid. There is nothing left on this link.");
        return;
      }
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-6 text-center text-white">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate · Alpha</p>
          <h1 className="mt-2 font-display text-3xl">This is not a bearer</h1>
          <p className="mt-2 text-sm text-white/55">The instrument is the code after the hash.</p>
          <a href="/private" className="mt-4 inline-flex h-11 items-center rounded-full bg-white px-4 text-sm font-semibold text-black">Open SENDAPrivate</a>
        </div>
      </main>
    );
  }
  if (!bearer) return <main className="min-h-dvh bg-[#07080c]" />;

  if (claimed) {
    const when = new Date(claimed.at).toLocaleString();
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-4 text-white">
        <article className="w-full max-w-md rounded-[28px] border border-white/10 bg-[#101210] p-5">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#ffb4a2]">ALREADY CLAIMED</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Bearer ticket</h1>
          <p className="mt-3 text-sm leading-relaxed text-white/60">{claimLine}</p>
          <p className="mt-4 break-all font-mono text-xs text-white/45">{bearer.address}</p>
          <a className="mt-4 block break-all font-mono text-sm text-[#d7e36a]" href={`https://solscan.io/tx/${claimed.signature}`} target="_blank" rel="noreferrer">{claimed.signature}</a>
          {claimed.to ? <p className="mt-3 font-mono text-sm text-white/80">Claimed into {claimed.to}</p> : null}
          <p className="mt-2 text-xs text-white/40">{when}</p>
          {claimLine.startsWith("Sent. Still") ? (
            <button type="button" onClick={() => void settleWitness(claimed.signature).then((witness) => setClaimLine(witness === "final" ? "This ticket has paid." : witness === "failed" ? "The chain rejected it." : claimLine))} className="mt-4 h-11 w-full rounded-full border border-white/15 text-sm">Check again</button>
          ) : (
            <button type="button" onClick={() => load(bearer)} className="mt-4 h-11 w-full rounded-full border border-white/15 text-sm">Read it again</button>
          )}
        </article>
      </main>
    );
  }

  if (landed) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-6 text-center text-white">
        <div className="senda-pop">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">Out of the code</p>
          <h1 className="mt-2 font-display text-5xl">It's in your wallet.</h1>
          <p className="mt-3 text-sm text-white/55">The USDC left the bearer. This code does not hold it anymore.</p>
          <p className="mt-4 break-all font-mono text-[11px] text-white/35">{landed}</p>
        </div>
      </main>
    );
  }

  const qr = href ? <PayQr value={href} /> : null;

  if (pass) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#07080c] px-4 text-center text-white">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">SENDAPrivate</p>
          <h1 className="mt-2 font-display text-4xl">{bearer.label || "Bearer"}</h1>
          <p className="mt-2 text-sm text-white/55">This is what they see when they tap the link, scan the QR, or paste the token.</p>
          <div className="mt-6 flex justify-center"><PayQr value={href} className="h-[240px] w-[240px]" /></div>
          <p className="mt-4 break-all text-left font-mono text-sm leading-relaxed text-white">{href}</p>
          <div className="mt-3 grid gap-2">
            <button type="button" onClick={() => void navigator.share?.({ title: "Senda bearer", text: "Tap to open it.", url: href }).catch(() => navigator.clipboard.writeText(href))} className="h-12 rounded-full bg-[#d7e36a] text-sm font-semibold text-black">Share the link</button>
            <button type="button" onClick={() => void navigator.clipboard.writeText(href.slice(href.indexOf("#") + 1))} className="h-11 rounded-full border border-white/15 text-sm">Copy the token</button>
          </div>
          <button type="button" onClick={() => setPass(false)} className="mt-6 h-11 rounded-full border border-white/15 px-4 text-sm">Back to the instrument</button>
        </div>
      </main>
    );
  }

  const solSpendable = (sol ?? 0) > 0.002;
  const ready = pieces.length > 0 || (usd ?? 0) > 0 || solSpendable;
  const canSplit = (usd ?? 0) > 0 && (sol ?? 0) > 0;

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-8 text-white">
      <article className="senda-card mx-auto max-w-md">
        <BearerGate
          open={gate}
          onAgree={() => {
            agreeBearer();
            setGate(false);
            const go = pending;
            setPending(null);
            go?.();
          }}
          onClose={() => {
            setGate(false);
            setPending(null);
          }}
        />
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">The claim</p>
        <h1 className="mt-2 font-display text-4xl tracking-tight">{bearer.label || "Bearer"}</h1>
        <div className="mt-3 flex items-end justify-between gap-3">
          <p className={`font-mono text-5xl ${ready ? "senda-amount" : ""}`}>{pieces.length ? pieces.map((row) => `${row.ui} ${row.symbol}`).join(" · ") : usd == null && sol == null ? (miss ? "—" : "…") : (usd ?? 0) > 0 ? `$${usd!.toFixed(2)}` : solSpendable ? `${sol!.toFixed(4)} SOL` : "$0.00"}</p>
          <div className="shrink-0 rounded-2xl bg-[#d7e36a] px-3 py-2 text-right text-black">
            <p className="font-mono text-sm font-semibold">+ {sol == null ? "…" : sol.toFixed(4)}</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em]">SOL</p>
          </div>
        </div>
        {miss ? (
          <div className="mt-2">
            <p className="text-sm text-[#ff5d73]">{miss}</p>
            <button type="button" onClick={() => load(bearer)} className="mt-3 h-11 w-full rounded-full border border-white/15 text-sm">Retry the read</button>
          </div>
        ) : null}
        {cover ? <p className="mt-2 text-xs leading-relaxed text-white/50">{cover}</p> : null}
        {!pieces.length && solSpendable ? <p className="mt-2 text-xs leading-relaxed text-white/50">No token is in this code. The SOL can still come back to an address you paste. This page signs with the code. Phantom does not sign the claim. The public face of the ticket cannot.</p> : null}
        <div className="mt-5 grid gap-2">
          <button type="button" disabled={busy || !ready || !covered} onClick={() => void redeem()} className={`h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40 ${ready && covered ? "senda-claim" : ""}`}>{busy ? "Moving" : "Take it out"}</button>
          <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Solana address" spellCheck={false} className="h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          <button type="button" disabled={busy || !ready || !covered || !to.trim()} onClick={() => void toAddress()} className="h-11 w-full rounded-full border border-white/15 text-sm disabled:opacity-40">Send</button>
          <button type="button" onClick={() => setPass(true)} className="h-11 w-full rounded-full border border-white/15 text-sm">Hand on</button>
        </div>
        <div className="mt-4 rounded-2xl border border-white/10 p-3">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Or cash</p>
          <p className="mt-1 text-xs leading-relaxed text-white/45">Their call. The USDC in this code moves to Base, then Peer pays the handle. You sign twice. MetaMask, then the code.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {["venmo", "cashapp", "zelle", "revolut", "wise", "paypal", "chime", "monzo", "upi", "xmoney"].map((id) => (
              <button key={id} type="button" onClick={() => setCashRail(id)} className={`h-8 rounded-full px-3 text-xs font-semibold ${cashRail === id ? "bg-[#d7e36a] text-black" : "bg-white/10 text-white/70"}`}>{id}</button>
            ))}
          </div>
          <input value={cashWho} onChange={(event) => setCashWho(event.target.value)} placeholder="@handle or email" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
          <button type="button" disabled={busy || !ready || !covered} onClick={() => void cashNow()} className="mt-2 h-11 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">{busy ? "Moving" : `Cash out $${(usd ?? 0).toFixed(2)}`}</button>
          {cashLine ? <p className="mt-2 text-xs leading-relaxed text-white/60">{cashLine}</p> : null}
        </div>
        <div className="mt-4">{qr}</div>
        <p className="mt-3 break-all font-mono text-[11px] text-white/35">{bearer.address}</p>
        <button type="button" onClick={() => load(bearer)} className="mt-3 h-11 rounded-full border border-white/15 px-4 text-sm">Refresh</button>
        <details className="mt-4 rounded-2xl border border-white/10 p-3">
          <summary className="cursor-pointer text-sm text-white/70">4 · Only part of it</summary>
          <p className="mt-2 text-xs leading-relaxed text-white/45">Pay an amount to the address above, or split that amount into a new code. The rest stays here. The code pays. These need the SOL the sender put in.</p>
          <label className="mt-3 block text-xs text-white/45">Amount</label>
          <input value={part} onChange={(event) => setPart(event.target.value)} inputMode="decimal" placeholder="5.00" className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          <div className="mt-3 grid gap-2">
            <button type="button" disabled={busy || !canSplit || !to.trim()} onClick={() => void payPart()} className="h-11 rounded-full border border-white/15 text-sm disabled:opacity-40">Pay this much to the address</button>
            <button type="button" disabled={busy || !canSplit} onClick={() => void split()} className="h-11 rounded-full border border-white/15 text-sm disabled:opacity-40">Split this much into a new code</button>
          </div>
        </details>
        {child ? (
          <div className="senda-pop mt-4 rounded-2xl border border-white/10 p-3">
            <p className="text-sm text-white/70">The new code. Hand it. This page does not keep it.</p>
            <div className="mt-3"><PayQr value={child} /></div>
            <p className="mt-2 break-all font-mono text-[11px] text-white/50">{child}</p>
          </div>
        ) : null}
      </article>
    </main>
  );
}
