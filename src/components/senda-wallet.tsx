import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ProblemSeries } from "@/components/problem-series";
import { frozenWhy } from "@/lib/desk-freeze";
import { ensurePasskey } from "@/lib/passkey";
import { listCofferWallets, ensureHoldWallet, type CofferListed } from "@/lib/coffer";
import { falconFor, makeFalcon, type FalconRecord } from "@/lib/native-recovery";
import { sealText } from "@/lib/private-box";
import { commitSend, purse, reviewSend, trail } from "@/lib/solana-native";

type Move = { signature: string; time: number; failed: boolean };

function short(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** A Senda account on Coffer. Switching accounts does not mint a new address. A send is reviewed before the key is opened. */
export function SendaWallet() {
  const [rows, setRows] = useState<CofferListed[]>([]);
  const [id, setId] = useState("");
  const [held, setHeld] = useState<{ sol: number; usdc: number } | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [to, setTo] = useState("");
  const [sol, setSol] = useState("0.01");
  const [review, setReview] = useState("");
  const [ready, setReady] = useState(false);
  const [hold, setHold] = useState<CofferListed | null>(null);
  const [holdPass, setHoldPass] = useState("");
  const [holdSol, setHoldSol] = useState("");
  const [receipt, setReceipt] = useState("");
  const [falcon, setFalcon] = useState<FalconRecord | null>(null);
  const [busy, setBusy] = useState("");
  const [holdBal, setHoldBal] = useState<{ sol: number; usdc: number } | null>(null);
  const secure = typeof window === "undefined" || window.isSecureContext;
  const current = rows.find((row) => row.id === id) || rows[0];

  useEffect(() => {
    void listCofferWallets()
      .then((listed) => {
        const mine = listed.filter((row) => row.label.startsWith("Senda ") && row.label !== "Senda hold" && row.network === "mainnet-beta" && row.type !== "nested");
        setRows(mine);
        setId((cur) => cur || mine.find((row) => row.label === "Senda trading")?.id || mine[0]?.id || "");
      })
      .catch(() => setRows([]));
  }, []);

  useEffect(() => {
    if (!current?.address) return;
    let live = true;
    void purse({ data: { address: current.address } }).then((row) => live && setHeld(row)).catch(() => live && setHeld(null));
    void trail({ data: { address: current.address } }).then((row) => live && setMoves(row)).catch(() => live && setMoves([]));
    setReview("");
    setReady(false);
    return () => {
      live = false;
    };
  }, [current?.address]);

  async function openHold() {
    setBusy("hold");
    try {
      const row = await ensureHoldWallet({ data: { network: "mainnet-beta" } });
      setHold(row);
      setFalcon(falconFor(row.address));
      const bal = await purse({ data: { address: row.address } }).catch(() => null);
      setHoldBal(bal);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The long-term wallet did not open.");
    } finally {
      setBusy("");
    }
  }

  async function sealHold() {
    if (!hold) return;
    const amount = Number(holdSol);
    if (!(amount > 0)) return toast.error("Say how much SOL this send is.");
    if (holdPass.length < 8) return toast.error("The seal needs 8 characters. They are not stored.");
    setBusy("seal");
    try {
      const sealed = await sealText(JSON.stringify({ to: hold.address, sol: amount, at: Date.now() }), holdPass);
      if (sealed.v !== 3 || !sealed.kem) throw new Error("The seal did not use ML-KEM-1024.");
      setReceipt(JSON.stringify(sealed));
      setHoldPass("");
      toast.success("Sealed with ML-KEM-1024. The passphrase was not stored.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The send was not sealed.");
    } finally {
      setBusy("");
    }
  }

  async function makeRecovery() {
    if (!hold) return;
    if (holdPass.length < 8) return toast.error("The Falcon secret uses the same passphrase. It is not stored.");
    setBusy("falcon");
    try {
      const row = await makeFalcon(hold.address, holdPass);
      setFalcon(row);
      setHoldPass("");
      toast.success("Falcon-512 key checked and sealed. The chain does not verify it.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The recovery key was not stored.");
    } finally {
      setBusy("");
    }
  }

  async function reviewIt() {
    if (!secure) return toast.error("This page is not a secure connection. Nothing was signed.");
    const heldDesk = frozenWhy();
    if (heldDesk) return toast.error(heldDesk);
    if (!current) return;
    const amount = Number(sol);
    if (!(amount > 0) || amount > 0.5) return toast.error("A send from this wallet is 0.5 SOL or less.");
    if (to.trim().length < 32) return toast.error("Paste the address that should receive it.");
    if (to.trim() === current.address) return toast.error("That is this same wallet.");
    setBusy("review");
    setReady(false);
    try {
      const row = await reviewSend({ data: { fromId: current.id, to: to.trim(), sol: amount } });
      setReview(row.ok
        ? `Review · ${amount} SOL leaves this wallet. Network fee about ${row.feeSol} SOL. ${row.why}`
        : row.why);
      setReady(row.ok);
    } catch (error) {
      setReview(error instanceof Error ? error.message : "The review did not finish. Nothing was signed.");
      setReady(false);
    } finally {
      setBusy("");
    }
  }

  async function send() {
    if (!secure) return toast.error("This page is not a secure connection. Nothing was signed.");
    const heldDesk = frozenWhy();
    if (heldDesk) return toast.error(heldDesk);
    if (!current || !ready) return toast.error("Review it first. A failed review does not sign.");
    setBusy("send");
    try {
      await ensurePasskey(0);
      const sent = await commitSend({ data: { fromId: current.id, to: to.trim(), sol: Number(sol) } });
      toast.success(`Sent. ${sent.signature.slice(0, 8)}…`);
      setReady(false);
      setReview(`Sent. ${sent.signature}`);
      const again = await purse({ data: { address: current.address } }).catch(() => null);
      if (again) setHeld(again);
      const next = await trail({ data: { address: current.address } }).catch(() => []);
      setMoves(next);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was signed.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      <ProblemSeries />
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Senda wallet · Coffer</p>
      <h2 className="mt-1 text-xl font-semibold">The address stays. The send is reviewed first.</h2>
      <p className="mt-2 max-w-xl text-sm text-white/55">The long-term wallet is a deposit address. It is not under the trading cap, and a trade cannot spend it. Ethos’s older smart wallet cannot be exported and is not a place to send funds. This one is. The key stays at Coffer. This page does not print it.</p>
      <div className="senda-gloss mt-3 rounded-2xl p-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">Long hold · mainnet</p>
        {hold ? (
          <>
            <p className="mt-2 break-all font-mono text-sm">{hold.address}</p>
            <p className="mt-1 font-mono text-xs text-white/55">{holdBal ? `${holdBal.sol.toFixed(4)} SOL · ${holdBal.usdc.toFixed(2)} USDC` : "Reading mainnet…"}</p>
            <button type="button" onClick={() => void navigator.clipboard.writeText(hold.address).then(() => toast.success("Hold address copied."))} className="mt-2 text-xs font-semibold text-accent">Copy the hold address</button>
            <div className="mt-3 grid gap-2 sm:grid-cols-[7rem_1fr_auto]">
              <input value={holdSol} onChange={(event) => setHoldSol(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="SOL in this send" placeholder="SOL" className="h-11 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
              <input value={holdPass} onChange={(event) => setHoldPass(event.target.value)} type="password" autoComplete="new-password" aria-label="Passphrase for the seal" placeholder="Passphrase, not stored" className="h-11 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
              <button type="button" disabled={busy !== ""} onClick={() => void sealHold()} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">{busy === "seal" ? "Sealing" : "Seal the send"}</button>
            </div>
            {receipt ? <p className="mt-2 break-all font-mono text-[10px] text-white/55">{receipt.slice(0, 180)}…</p> : null}
            <p className="mt-2 text-xs leading-relaxed text-white/45">The receipt is ML-KEM-1024 plus X25519, then AES-256. SHAKE256 only mixes the two secrets. A SHA-256 hash is not the lock. The SOL transfer on Solana is still signed with Ed25519. The network will not accept a post-quantum signature.</p>
            <button type="button" disabled={busy !== ""} onClick={() => void makeRecovery()} className="mt-3 h-10 rounded-full border border-white/15 px-4 text-xs font-semibold">{busy === "falcon" ? "Checking Falcon" : "Make the Falcon recovery key"}</button>
            {falcon ? <p className="mt-2 text-xs leading-relaxed text-white/55">Falcon-512 public key is sealed to this address on this device. The secret was checked, then wiped from the page. Mainnet does not verify it. The Solana test cluster signs with this scheme.</p> : null}
          </>
        ) : (
          <button type="button" disabled={busy !== ""} onClick={() => void openHold()} className="mt-2 h-10 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">{busy === "hold" ? "Opening" : "Open the long-term address"}</button>
        )}
        <p className="mt-2 text-xs leading-relaxed text-white/45">{secure ? "This page is on a secure connection. TLS 1.3, X25519MLKEM768, and a P-384 certificate are set on the host that terminates HTTPS. This page cannot see the key-exchange group, so it does not claim one." : "This page is not a secure connection. Do not send a seed here. A send from the trading wallets is refused."}</p>
      </div>
      <div className="mt-3 flex gap-1 overflow-x-auto">
        {rows.map((row) => (
          <button key={row.id} type="button" onClick={() => setId(row.id)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${current?.id === row.id ? "bg-white text-black" : "bg-white/10"}`}>
            {row.label.replace(/^Senda /, "")}
          </button>
        ))}
      </div>
      {current ? (
        <>
          <p className="mt-3 font-mono text-3xl tabular-nums">{held ? `${held.sol.toFixed(4)} SOL` : "—"}</p>
          <p className="mt-1 font-mono text-sm text-white/60">{held ? `${held.usdc.toFixed(2)} USDC · mainnet` : "Reading mainnet…"}</p>
          <p className="mt-1 font-mono text-xs text-white/45">{short(current.address)}</p>
          <button type="button" onClick={() => void navigator.clipboard.writeText(current.address).then(() => toast.success("Address copied."))} className="mt-2 text-xs font-semibold text-accent">Copy address</button>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_7rem_auto_auto]">
            <input value={to} onChange={(event) => { setTo(event.target.value.trim()); setReady(false); }} placeholder="Where SOL goes" spellCheck={false} className="h-11 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-xs" />
            <input value={sol} onChange={(event) => { setSol(event.target.value.replace(/[^0-9.]/g, "")); setReady(false); }} inputMode="decimal" aria-label="SOL to send" className="h-11 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
            <button type="button" disabled={busy !== ""} onClick={() => void reviewIt()} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">{busy === "review" ? "Reviewing" : "Review"}</button>
            <button type="button" disabled={busy !== "" || !ready} onClick={() => void send()} className="h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-40">{busy === "send" ? "Signing" : "Send"}</button>
          </div>
          {review ? <p className={`mt-3 text-sm ${ready ? "text-white/80" : "text-red-300"}`}>{review}</p> : null}
          <ul className="mt-4 space-y-1">
            {moves.length === 0 ? <li className="text-xs text-white/40">No mainnet activity on this address yet.</li> : null}
            {moves.map((move) => (
              <li key={move.signature} className="flex items-baseline justify-between gap-3 font-mono text-[11px] text-white/55">
                <span>{short(move.signature)}</span>
                <span>{move.failed ? "Failed" : "Confirmed"}{move.time ? ` · ${new Date(move.time * 1000).toLocaleDateString()}` : ""}</span>
              </li>
            ))}
          </ul>
        </>
      ) : <p className="mt-3 text-sm text-white/45">The mainnet wallets open from the fund row above. They show here once Coffer has them.</p>}
    </section>
    </div>
  );
}
