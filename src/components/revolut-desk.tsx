import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PrepaidCard } from "@/components/prepaid-card";
import { RevolutOpen } from "@/components/revolut-open";
import { paySol } from "@/lib/solana-pay";
import { liveSolAddress, rememberPhantom } from "@/lib/phantom";
import { connectWallet, detectWallets, liveSeats, type WalletId } from "@/lib/wallets";
import { cleanTag, openRevolutApp, readRevolut, revolutReceiveUrl, saveRevolut, type SleeveCcy } from "@/lib/revolut-link";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const CCYS: SleeveCcy[] = ["USD", "EUR", "GBP", "MXN"];

function short(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

const SOL_WALLETS: WalletId[] = ["phantom", "solflare", "backpack", "okx", "glow", "bitget", "trust", "coinbase-sol", "nightly", "coin98"];

/** Revolut receive, fund, and withdraw. Any Solana wallet can connect. SOL is the only coin Revolut sends on Solana. */
export function RevolutDesk() {
  const wallet = useWallet();
  const linked = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const [live, setLive] = useState("");
  const [choices, setChoices] = useState<{ id: WalletId; name: string; installed: boolean }[]>([]);
  const owner = linked || live;
  const saved = typeof window === "undefined" ? null : readRevolut();
  const [tag, setTag] = useState(saved?.tag ?? "");
  const [ccy, setCcy] = useState<SleeveCcy>("USD");
  const [amount, setAmount] = useState("20");
  const [mode, setMode] = useState<"receive" | "pay">("receive");
  const [qr, setQr] = useState("");
  const [fundTo, setFundTo] = useState(owner);
  const [fundQr, setFundQr] = useState("");
  const [revoltSol, setRevoltSol] = useState("");
  const [outSol, setOutSol] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const clean = cleanTag(tag);
  const n = Number(amount);
  const receive = clean ? revolutReceiveUrl(clean) : "";
  const fund = fundTo.trim() || owner;

  useEffect(() => {
    const pull = () => {
      const seat = liveSeats()[0]?.address || liveSolAddress();
      setLive(seat);
      setChoices(detectWallets().filter((row) => row.chain === "solana" && SOL_WALLETS.includes(row.id)));
    };
    pull();
    const id = window.setInterval(pull, 1200);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (owner && !fundTo) setFundTo(owner);
  }, [owner, fundTo]);

  useEffect(() => {
    if (!receive) {
      setQr("");
      return;
    }
    let live = true;
    void import("qrcode").then((QR) =>
      QR.default.toDataURL(receive, { margin: 1, width: 280, color: { dark: "#111111", light: "#ffffff" } }).then((url) => {
        if (live) setQr(url);
      }),
    );
    return () => {
      live = false;
    };
  }, [receive]);

  useEffect(() => {
    if (!fund || fund.length < 32) {
      setFundQr("");
      return;
    }
    let live = true;
    void import("qrcode").then((QR) =>
      QR.default.toDataURL(fund, { margin: 1, width: 220, color: { dark: "#111111", light: "#ffffff" } }).then((url) => {
        if (live) setFundQr(url);
      }),
    );
    return () => {
      live = false;
    };
  }, [fund]);

  async function connect(id: WalletId, name: string) {
    setBusy(true);
    try {
      const row = await connectWallet(id);
      if (row.chain !== "solana") return;
      if (id === "phantom") rememberPhantom(row.address);
      const kept = wallet.linkChain(row.address, name, id === "phantom" ? "phantom" : "solana");
      if (!kept.ok && kept.error && kept.error !== "Already linked.") toast.error(kept.error);
      setFundTo(row.address);
      toast.success(`${name} is connected. ${short(row.address)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That wallet did not connect.");
    } finally {
      setBusy(false);
    }
  }

  function keep() {
    if (!clean) {
      toast.error("That Revtag is not valid.");
      return;
    }
    saveRevolut(clean, owner);
    toast.success(`@${clean} is the Revolut tag on this account.`);
  }

  async function share() {
    if (!receive) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: `@${clean}`, text: "Scan to get paid", url: receive });
        return;
      }
      await navigator.clipboard.writeText(receive);
      toast.success("Revolut link copied.");
    } catch {
      /* dismissed */
    }
  }

  async function withdraw() {
    if (!owner) {
      toast.error("Connect Phantom. That wallet signs the withdrawal.");
      return;
    }
    const sol = Number(outSol);
    if (!(sol > 0)) {
      toast.error("Enter an amount of SOL.");
      return;
    }
    setBusy(true);
    try {
      const sig = await paySol({ owner, to: revoltSol.trim(), sol });
      toast.success(`Sent. ${sig.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Revolut did not get the SOL.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      <header>
        <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Revolut</p>
        <h1 className="mt-1 text-3xl tracking-tight">Fund in. Pay out. The app stays theirs.</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">Senda does not hold a Revolut balance. A Revtag takes a payment inside their app. SOL is the coin Revolut will send on Solana into a wallet here. Their USDC leaves on Ethereum. Do not paste a Solana address for that.</p>
      </header>

      <section className="mx-auto max-w-md rounded-[28px] border border-white/10 bg-[#10131c] p-4">
        <div className="flex items-center justify-between">
          <div className="mx-auto flex rounded-full bg-black/40 p-1">
            <button type="button" onClick={() => setMode("pay")} className={`rounded-full px-4 py-1.5 text-sm ${mode === "pay" ? "bg-white/15" : "text-white/50"}`}>Pay</button>
            <button type="button" onClick={() => setMode("receive")} className={`rounded-full px-4 py-1.5 text-sm ${mode === "receive" ? "bg-white/15" : "text-white/50"}`}>Receive</button>
          </div>
        </div>
        {mode === "receive" ? (
          <div className="mt-4 text-center">
            {qr ? <img src={qr} alt="" className="mx-auto size-64 rounded-2xl bg-white p-3" /> : <div className="mx-auto grid size-64 place-items-center rounded-2xl bg-black/40 text-sm text-white/40">Add a Revtag</div>}
            <p className="mt-4 flex items-center justify-center gap-2 text-lg font-semibold">
              {clean ? `@${clean}` : "No tag"}
              {clean ? (
                <button type="button" aria-label="Copy Revtag" onClick={() => void navigator.clipboard.writeText(`@${clean}`)} className="text-white/50">
                  copy
                </button>
              ) : null}
            </p>
            <p className="mx-auto mt-2 max-w-xs text-sm text-white/55">Scan to get paid by anyone, even if they're not on Revolut.</p>
            <button type="button" disabled={!receive} onClick={() => void share()} className="mt-4 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black disabled:opacity-40">Share link</button>
          </div>
        ) : (
          <div className="mt-4">
            <div className="flex flex-wrap items-center gap-2">
              {CCYS.map((id) => (
                <button key={id} type="button" onClick={() => setCcy(id)} className={`rounded-full px-3 py-2 text-xs font-semibold ${ccy === id ? "bg-accent text-accent-fg" : "bg-white/10"}`}>{id}</button>
              ))}
              <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="Amount" className="w-24 bg-transparent font-mono text-3xl outline-none" />
            </div>
            {clean && n > 0 ? (
              <div className="mt-3">
                <RevolutOpen tag={clean} ccy={ccy} amount={n} note="Senda" wallet={owner} product="revolut" usd={n} desk="revolut" />
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">A valid tag and an amount open Revolut.</p>
            )}
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="@revtag" aria-label="Revtag" className="min-h-11 min-w-[12rem] flex-1 rounded-xl border border-white/10 bg-black/30 px-3 text-sm" />
          <button type="button" onClick={keep} className="min-h-11 rounded-full border border-white/15 px-4 text-sm font-semibold">Keep the tag</button>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
          <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Fund a wallet from Revolut</p>
          <p className="mt-2 text-sm text-muted">Connect the Solana wallet that should receive the SOL. Then in Revolut: Crypto, Send, SOL, Solana network. Scan this or paste the address. Their USDC is an Ethereum send. It will not arrive here.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {(choices.some((row) => row.installed) ? choices.filter((row) => row.installed) : choices.filter((row) => row.id === "phantom" || row.id === "solflare" || row.id === "backpack")).map((row) => (
              <button key={row.id} type="button" disabled={busy} onClick={() => void connect(row.id, row.name)} className="min-h-10 rounded-full border border-white/15 px-3 text-sm font-semibold disabled:opacity-40">
                {row.installed ? row.name : `Connect ${row.name}`}
              </button>
            ))}
          </div>
          <input value={fund} onChange={(e) => setFundTo(e.target.value)} placeholder="Solana address" aria-label="Wallet to fund" className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs" />
          <p className="mt-2 text-xs text-white/45">{owner ? `Connected · ${short(owner)}` : "Connect Phantom, or paste a Coffer address."}</p>
          {fundQr ? <img src={fundQr} alt="" className="mt-3 size-40 rounded-xl bg-white p-2" /> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {fund.length > 30 ? <button type="button" onClick={() => void navigator.clipboard.writeText(fund)} className="min-h-10 rounded-full bg-white px-4 text-sm font-semibold text-black">Copy address</button> : null}
            <button type="button" onClick={openRevolutApp} className="min-h-10 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg">Open Revolut</button>
          </div>
        </div>
        <div className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
          <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Withdraw into Revolut</p>
          <p className="mt-2 text-sm text-muted">In Revolut, open SOL and copy the receive address. Phantom signs. The SOL leaves this wallet and Revolut credits it when the transfer lands. Senda does not see the Revolut balance.</p>
          <input value={revoltSol} onChange={(e) => setRevoltSol(e.target.value)} placeholder="Revolut SOL address" aria-label="Revolut SOL address" className="mt-3 w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-xs" />
          <input value={outSol} onChange={(e) => setOutSol(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="SOL to send" className="mt-2 w-32 bg-transparent font-mono text-3xl outline-none" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busy || !owner} onClick={() => void withdraw()} className="min-h-10 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">{busy ? "Signing…" : "Send SOL"}</button>
            <Link to="/wallet" className="inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-sm">Swap to SOL first</Link>
          </div>
        </div>
      </section>
      <PrepaidCard owner={owner} />
    </div>
  );
}
