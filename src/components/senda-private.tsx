import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BearMake } from "@/components/bear-make";
import { PayQr } from "@/components/pay-qr";
import { PayScan } from "@/components/pay-scan";
import { PrivateNote } from "@/components/private-note";
import { PayslipDesk } from "@/components/payslip-desk";
import { SeriesLaunch } from "@/components/series-launch";
import { bearBag, bearerSol, releaseBear } from "@/lib/bear";
import { bearerLink, bearerToken, joinTwin, openBearer, type Bearer } from "@/lib/bear-link";
import { keptBears } from "@/lib/bear-book";
import { armVault, shutVault, unlockVault, vaultArmed, vaultCodes, vaultCount, vaultOpen } from "@/lib/bear-vault";
import { explainPayment } from "@/lib/payment-error";
import { connectPhantom } from "@/lib/phantom";
import { lineJoin, openSealed, sealedBlob } from "@/lib/seal";
import { useWalletCtx } from "@/lib/wallet-context";
import { seatLabel } from "@/lib/wallets";

function openSame(text: string) {
  if (sealedBlob(text)) {
    toast.message("That picture is sealed. The key stays on this page.");
    return;
  }
  const opened = openBearer(text);
  if (!opened) {
    toast.error("That is not a bearer. A link, a token, and a photo of the QR are the same key.");
    return;
  }
  window.location.assign(`${window.location.origin}${bearerLink(opened.secret, opened.label)}`);
}

function Vault() {
  const [pin, setPin] = useState("");
  const [open, setOpen] = useState(vaultOpen());
  const [armed, setArmed] = useState(vaultArmed());
  const [count, setCount] = useState(0);
  const [codes, setCodes] = useState<string[]>([]);
  const made = typeof window === "undefined" ? 0 : keptBears("").length;

  useEffect(() => {
    setArmed(vaultArmed());
    setOpen(vaultOpen());
    setCount(vaultCount());
  }, []);

  async function lock() {
    const tokens = keptBears("").map((row) => row.token).filter((token) => token.length > 20);
    if (!tokens.length) {
      toast.error("Make a code first. There is nothing to lock.");
      document.getElementById("make-a-code")?.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    try {
      await armVault(pin, tokens);
      setArmed(true);
      setOpen(true);
      setCount(vaultCount());
      setCodes(await vaultCodes());
      setPin("");
      toast.success("Locked. Every new code on this phone goes into the vault.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The lock did not set.");
    }
  }

  async function openIt() {
    const ok = await unlockVault(pin);
    if (!ok) {
      toast.error("That lock does not open it.");
      return;
    }
    setOpen(true);
    setCount(vaultCount());
    setCodes(await vaultCodes());
    setPin("");
  }

  return (
    <section className="mt-4 rounded-[28px] border border-white/10 bg-[#10131c] p-4">
      <p className="font-mono text-[11px] text-[#d7e36a]">Phone lock</p>
      <h2 className="mt-1 text-2xl font-semibold">Your codes, behind a lock</h2>
      {!armed && made < 1 ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-white/60">There is nothing to lock yet. Make a code first. Then set a 4-digit lock, and every code after that goes in.</p>
          <button type="button" onClick={() => document.getElementById("make-a-code")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Make a code</button>
        </>
      ) : null}
      {!armed && made > 0 ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-white/60">{made} code{made === 1 ? "" : "s"} on this phone. Set a 4-digit lock. After that, every new code goes into the vault. Forget the lock and this phone cannot open the copy. Senda does not keep one.</p>
          <input value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="4 digits" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-lg tracking-[0.4em] outline-none" />
          <button type="button" onClick={() => void lock()} className="mt-3 h-11 rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-[#101210]">Lock the vault</button>
        </>
      ) : null}
      {armed && !open ? (
        <>
          <p className="mt-2 text-sm leading-relaxed text-white/60">{count} code{count === 1 ? "" : "s"} inside. Enter the lock to see them.</p>
          <input value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="4 digits" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-lg tracking-[0.4em] outline-none" />
          <button type="button" onClick={() => void openIt()} className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open the vault</button>
        </>
      ) : null}
      {armed && open ? (
        <>
          <p className="mt-2 text-sm text-white/60">Open. A new code made on this phone is filed here.</p>
          <ul className="mt-3 space-y-3">
            {codes.map((token) => (
              <li key={token.slice(0, 24)} className="rounded-2xl border border-white/10 bg-black/30 p-3 text-center">
                <PayQr value={token} className="mx-auto h-28 w-28" />
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => { shutVault(); setOpen(false); setCodes([]); }} className="mt-3 h-11 rounded-full border border-white/15 px-4 text-sm font-semibold">Close the vault</button>
        </>
      ) : null}
    </section>
  );
}

export function SealedOpen({ secret }: { secret: Uint8Array }) {
  const opened = openBearer(bearerToken(secret));
  const w = useWalletCtx();
  const linked = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const walletName = seatLabel(w.w.links).name || "Wallet";
  const [usd, setUsd] = useState<number | null>(null);
  const [sol, setSol] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState("");

  function read(row: Bearer) {
    void bearBag(row.address).then((bag) => setUsd(bag.find((item) => item.symbol === "USDC")?.ui ?? 0)).catch(() => setUsd(null));
    void bearerSol(row.address).then(setSol).catch(() => setSol(null));
  }

  useEffect(() => {
    if (opened) read(opened);
  }, [opened?.address]);

  async function sweep() {
    if (!opened) return;
    setBusy(true);
    try {
      const who = linked || (await connectPhantom());
      const signature = await releaseBear({ secret: opened.secret, to: who, allowWallet: true });
      setGone(signature);
      read(opened);
      toast.success(`Swept into ${walletName}. ${signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy(false);
    }
  }

  if (!opened) return null;
  return (
    <section className="mt-3 rounded-2xl border border-[#d7e36a]/40 bg-black/30 p-3">
      <p className="font-mono text-[11px] text-[#d7e36a]">Open on this phone</p>
      <p className="mt-1 text-sm leading-relaxed text-white/60">The key is in memory. It is not in the page address, and this screen does not draw it. Refresh and it locks again.</p>
      <p className="mt-2 break-all font-mono text-[11px] text-white/45">{opened.address}</p>
      <p className="mt-2 text-sm text-white">{usd == null ? "Reading…" : `$${usd.toFixed(2)} USDC`}{sol == null ? "" : ` · ${sol.toFixed(5)} SOL`}</p>
      {gone ? <p className="mt-2 break-all font-mono text-[11px] text-white/45">{gone}</p> : null}
      <button type="button" disabled={busy} onClick={() => void sweep()} className="mt-3 h-11 rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-[#101210] disabled:opacity-40">Sweep into {walletName}</button>
    </section>
  );
}

/** SENDAPrivate. The bearer, the note, and the claim. Tickets are a separate tab. */
export function SendaPrivate() {
  const [kind, setKind] = useState<"bearer" | "notes" | "slip">("bearer");
  const [code, setCode] = useState("");
  const [notePiece, setNotePiece] = useState("");
  const [cardPiece, setCardPiece] = useState("");
  const [openKey, setOpenKey] = useState("");
  const [live, setLive] = useState<Uint8Array | null>(null);
  const sealed = Boolean(sealedBlob(code));

  return (
    <main className="min-h-dvh bg-[#07080c] px-4 py-6 text-white">
      <div className="mx-auto max-w-3xl">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#d7e36a]">Capsule</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">The code is the capsule.</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/55">Whoever holds the code holds what is in it. Handing it over is not a transaction. The sweep is. Their wallet is not charged.</p>
        <ol className="mt-5 grid gap-2 sm:grid-cols-4">
          <li className="rounded-2xl border border-white/10 bg-[#10131c] p-3"><p className="font-mono text-[10px] text-[#d7e36a]">1 Empty vessel</p><p className="mt-1 text-xs leading-relaxed text-white/60">A key on this phone. No chain record. An empty code is not money.</p></li>
          <li className="rounded-2xl border border-white/10 bg-[#10131c] p-3"><p className="font-mono text-[10px] text-[#d7e36a]">2 Engine</p><p className="mt-1 text-xs leading-relaxed text-white/60">One signature. The USDC goes in whole. 0.0016 SOL rides beside it.</p></li>
          <li className="rounded-2xl border border-white/10 bg-[#10131c] p-3"><p className="font-mono text-[10px] text-[#d7e36a]">3 Handoff</p><p className="mt-1 text-xs leading-relaxed text-white/60">Scan, link, or paste. Same code. The chain is not touched.</p></li>
          <li className="rounded-2xl border border-white/10 bg-[#10131c] p-3"><p className="font-mono text-[10px] text-[#d7e36a]">4 Sweep</p><p className="mt-1 text-xs leading-relaxed text-white/60">The SOL inside pays the fee and opens their account. Short SOL, nothing moves.</p></li>
        </ol>
        <div className="mt-6 flex gap-2">
          <button type="button" onClick={() => setKind("bearer")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "bearer" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Bearer</button>
          <button type="button" onClick={() => setKind("notes")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "notes" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Notes</button>
          <button type="button" onClick={() => setKind("slip")} className={`h-11 rounded-full px-4 text-sm font-semibold ${kind === "slip" ? "bg-[#d6ff4a] text-[#101210]" : "bg-white/10"}`}>Slip</button>
        </div>
        <div className="mt-4" id="make-a-code">{kind === "bearer" ? <BearMake /> : kind === "notes" ? <PrivateNote /> : <PayslipDesk />}</div>
        {kind === "bearer" ? <Vault /> : null}
        <form
          className="mt-4 rounded-[28px] border border-white/10 bg-[#10131c] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            const trimmed = code.trim();
            const blob = sealedBlob(trimmed);
            if (blob) {
              void openSealed(blob, openKey.trim()).then((secret) => {
              if (!secret) {
                toast.error(blob.startsWith("vt1.") ? "That PIN does not open it. Nothing was spent." : "That key does not open it. Nothing was spent.");
                return;
              }
              setOpenKey("");
              setLive(secret);
              toast.success("Open. The picture stays sealed.");
              });
              return;
            }
            openSame(trimmed);
          }}
        >
          <p className="font-mono text-[11px] text-[#d7e36a]">Receive</p>
          <h2 className="mt-1 text-2xl font-semibold">Someone handed you a code</h2>
          <p className="mt-1 text-sm leading-relaxed text-white/50">Open the camera and point it at the square QR. Or choose a picture. Or paste the link in the box.</p>
          <div className="mt-3"><PayScan onCode={(text) => {
            const blob = sealedBlob(text);
            if (blob) {
              setCode(blob);
              toast.message(blob.startsWith("vt1.") ? "Vault. Enter the PIN. The picture is not enough." : "Veil. Enter the opening key. The picture is not enough.");
              return;
            }
            openSame(text);
          }} /></div>
          <input value={code} onChange={(event) => { setCode(event.target.value); setLive(null); }} placeholder="Paste the link or the token" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          {sealed ? <input value={openKey} onChange={(event) => setOpenKey(sealedBlob(code)?.startsWith("vt1.") ? event.target.value.replace(/\D/g, "").slice(0, 6) : event.target.value)} inputMode={sealedBlob(code)?.startsWith("vt1.") ? "numeric" : "text"} autoComplete="off" placeholder={sealedBlob(code)?.startsWith("vt1.") ? "6-digit PIN" : "Opening key"} className="mt-2 h-12 w-full rounded-2xl border border-[#d7e36a]/40 bg-black/30 px-3 font-mono text-sm outline-none" /> : null}
          <button type="submit" className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Open it</button>
          {live ? <SealedOpen secret={live} /> : null}
          <div className="mt-4 border-t border-white/10 pt-3">
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#c6a36a]">Twin — both pieces</p>
            <input value={notePiece} onChange={(event) => setNotePiece(event.target.value)} placeholder="Note piece" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <input value={cardPiece} onChange={(event) => setCardPiece(event.target.value)} placeholder="Key card" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
            <button
              type="button"
              onClick={() => {
                const left = notePiece.trim();
                const right = cardPiece.trim();
                if (/^[wpr]1\./.test(left) && /^[wpr]1\./.test(right)) {
                  const secret = lineJoin(left, right);
                  if (!secret) {
                    toast.error("Those two shares do not open it. Nothing was spent.");
                    return;
                  }
                  setLive(secret);
                  toast.success("Open. The key is in memory. It is not in the address.");
                  return;
                }
                const joined = joinTwin(left, right);
                if (!joined) {
                  toast.error("Those two pieces do not make a bearer. Nothing was spent.");
                  return;
                }
                openSame(bearerLink(joined.secret));
              }}
              className="mt-2 h-11 rounded-full border border-[#c6a36a] px-4 text-sm font-semibold text-[#c6a36a]"
            >
              Open both pieces
            </button>
          </div>
        </form>
        <div className="mt-8">
          <p className="text-xs text-white/40">A series is the same bearer, split into more than one code, after one instrument works.</p>
          <SeriesLaunch />
        </div>
      </div>
    </main>
  );
}
