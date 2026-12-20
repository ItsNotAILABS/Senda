import { useEffect, useState } from "react";
import { toast } from "sonner";
import { payToken } from "@/lib/solana-pay";
import { useWalletCtx } from "@/lib/wallet-context";
import { connectWallet, detectWallets, liveSeats, type WalletId } from "@/lib/wallets";

const USDC = new Set(["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU"]);
const WALLETS: WalletId[] = ["phantom", "solflare", "backpack", "okx", "trust", "coinbase-sol"];

type Order = { id: string; status: string; reference: string; amount: number | null };
type Session = { sessionToken: string; widgetUrl: string; sandbox: boolean; mode: "off-ramp" | "on-ramp" };

function walletName(address: string): string {
  return liveSeats().find((row) => row.address === address)?.name || "Wallet";
}

export function CashPickup() {
  const wallet = useWalletCtx();
  const linked = wallet.w.links.find((row) => row.kind === "phantom" || row.kind === "solana")?.address ?? "";
  const [who, setWho] = useState(linked);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [reason, setReason] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const installed = detectWallets().filter((row) => WALLETS.includes(row.id) && row.installed);

  async function load(walletAddress = who || linked) {
    const res = await fetch(`/api/ramps?wallet=${encodeURIComponent(walletAddress)}`);
    const body = (await res.json().catch(() => ({}))) as { configured?: boolean; error?: string; message?: string; orders?: Order[] };
    if (!res.ok) {
      setConfigured(false);
      setReason(body.error || body.message || "MoneyGram did not answer.");
      setOrders(body.orders || []);
      return;
    }
    setConfigured(Boolean(body.configured));
    setReason(body.error || "");
    setOrders(body.orders || []);
  }

  useEffect(() => {
    if (linked) setWho(linked);
  }, [linked]);

  useEffect(() => {
    void load(who || linked).catch(() => setConfigured(false));
  }, [who, linked]);

  useEffect(() => {
    if (!session || !orders.some((row) => row.status !== "paid_out" && row.status !== "completed")) return;
    const id = window.setInterval(() => void load(who), 8000);
    return () => window.clearInterval(id);
  }, [session, who, orders]);

  useEffect(() => {
    if (!session || !who) return;
    const origin = new URL(session.widgetUrl).origin;
    const frame = document.getElementById("ramps-frame") as HTMLIFrameElement | null;
    function onMessage(event: MessageEvent) {
      if (!session || event.origin !== origin) return;
      const data = event.data as { type?: string; payload?: Record<string, unknown> };
      if (!data?.type || !frame?.contentWindow) return;
      const reply = (type: string, payload: unknown) => frame.contentWindow?.postMessage({ type, payload }, origin);
      if (data.type === "RAMPS_READY") {
        reply("RAMPS_CONFIG", {
          sessionToken: session.sessionToken,
          wallet: { address: who, chain: "solana", asset: "USDC", walletType: "non-custodial" },
          transaction: { type: session.mode, asset: "USDC" },
        });
      }
      if (data.type === "RAMPS_CHECK_BALANCE") reply("RAMPS_BALANCE_RESULT", { ok: true });
      if (data.type === "RAMPS_TRANSACTION_CREATED" || data.type === "RAMPS_TRANSACTION_COMPLETE") {
        const id = String(data.payload?.id || "");
        const amount = Number(data.payload?.amount || 0);
        const status = String(data.payload?.status || "");
        if (id) {
          void fetch("/api/ramps", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ op: "remember", id, wallet: who, amount, status }),
          })
            .then(() =>
              data.type === "RAMPS_TRANSACTION_COMPLETE"
                ? fetch("/api/ramps", {
                    method: "POST",
                    headers: { "content-type": "application/json" },
                    body: JSON.stringify({ op: "status", id }),
                  })
                : null,
            )
            .then(() => load(who));
        }
      }
      if (data.type === "RAMPS_SIGN_TRANSACTION") {
        const payload = data.payload || {};
        const mint = String(payload.tokenAddress || "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
        if (!USDC.has(mint)) {
          reply("RAMPS_SIGN_ERROR", { reason: "That mint is not USDC." });
          return;
        }
        void payToken({
          owner: who,
          to: String(payload.to || ""),
          mint,
          symbol: "USDC",
          amount: Number(payload.amount || 0),
          decimals: Number(payload.tokenDecimals || 6),
        })
          .then((done) => reply("RAMPS_SIGN_SUCCESS", { txHash: done.signature }))
          .catch((error: unknown) => {
            reply("RAMPS_SIGN_ERROR", { reason: error instanceof Error ? error.message : "Not signed." });
          });
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [session, who]);

  async function useWallet(id: WalletId) {
    setBusy(true);
    try {
      const seat = liveSeats().find((row) => row.id === id);
      const address = seat?.address || (await connectWallet(id)).address;
      const kept = wallet.linkChain(address, seat?.name || id, "solana");
      if (!kept.ok && kept.error !== "Already linked.") throw new Error(kept.error || "Could not keep the address.");
      setWho(address);
      toast.success(`${seat?.name || id} ${address.slice(0, 4)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The wallet did not connect.");
    } finally {
      setBusy(false);
    }
  }

  async function start(mode: "off-ramp" | "on-ramp") {
    setBusy(true);
    try {
      const owner = who || linked;
      if (!owner) throw new Error("Connect Phantom, Solflare, or Backpack. The USDC leaves that wallet.");
      const res = await fetch("/api/ramps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "session", wallet: owner, mode }),
      });
      const body = (await res.json()) as Session & { configured?: boolean; error?: string };
      if (!res.ok || !body.sessionToken || !body.widgetUrl) throw new Error(body.error || "No session.");
      setSession({ sessionToken: body.sessionToken, widgetUrl: body.widgetUrl, sandbox: Boolean(body.sandbox), mode });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No session.");
    } finally {
      setBusy(false);
    }
  }

  async function refresh(id: string) {
    try {
      const res = await fetch("/api/ramps", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "status", id }),
      });
      const body = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !body.order) throw new Error(body.error || "No status.");
      await load(who);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "MoneyGram did not answer.");
    }
  }

  const name = who ? walletName(who) : "";
  const feeFree = Date.now() < Date.parse("2027-01-01T00:00:00Z");

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-semibold">Cash</h2>
        <span className="text-[11px] tracking-[0.14em] text-white/40 uppercase">MoneyGram</span>
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-1 text-center text-[10px] tracking-wide text-white/45 uppercase">
        {["Wallet", "Direction", "Their quote", "Reference"].map((step, i) => (
          <li key={step} className={i === 0 && who ? "text-white" : i === 2 && session ? "text-white" : i === 3 && orders.some((row) => row.reference) ? "text-white" : ""}>
            {i + 1}. {step}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm leading-snug text-white/60">
        USDC in the wallet you open. Their widget quotes the pickup. That wallet signs. Senda does not hold the USDC. A reference shows when their status read says completed. paid_out means the cash was collected.
        {feeFree ? " MoneyGram’s Solflare cash-out fee is $0 through December 31, 2026. The quote in the widget is the fee that applies." : " The fee is the one in their quote."}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {(installed.length ? installed : detectWallets().filter((row) => WALLETS.includes(row.id))).map((row) => (
          <button key={row.id} type="button" disabled={busy} onClick={() => void useWallet(row.id)} className={`min-h-10 rounded-full px-3 text-sm font-semibold ${who && walletName(who) === row.name ? "bg-white text-black" : "bg-white/10"}`}>
            {row.name}{row.installed ? "" : ""}
          </button>
        ))}
      </div>
      {who ? <p className="mt-2 font-mono text-xs text-white/55">{name} {who.slice(0, 4)}…{who.slice(-4)}</p> : <p className="mt-2 text-sm text-white/50">Connect a wallet before the quote. An agent can point you here. It cannot sign this.</p>}
      {configured === false ? <p className="mt-3 text-sm text-white/50">{reason}</p> : null}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={busy || configured === false || !who} onClick={() => void start("off-ramp")} className="flex min-h-12 items-center justify-center rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Opening" : "USDC to cash"}
        </button>
        <button type="button" disabled={busy || configured === false || !who} onClick={() => void start("on-ramp")} className="flex min-h-12 items-center justify-center rounded-full border border-white/15 text-sm font-semibold disabled:opacity-40">
          Cash to USDC
        </button>
      </div>
      {session ? (
        <p className="mt-3 text-xs text-white/45">
          {session.mode === "on-ramp" ? "Cash in. You get a code for the counter. USDC lands in this wallet when they settle." : `${name} signs the USDC inside the quote. The pickup reference appears when they mark it completed.`}
          {session.sandbox ? " Sandbox. This reference is not cash." : ""}
        </p>
      ) : null}
      {session ? <iframe id="ramps-frame" title="MoneyGram" src={session.widgetUrl} className="mt-3 h-[640px] w-full rounded-2xl border border-white/10 bg-white" /> : null}
      {orders.length ? (
        <ul className="mt-3 space-y-2">
          {orders.map((row) => (
            <li key={row.id} className="rounded-2xl border border-white/10 bg-black/30 px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">{row.status === "paid_out" ? "Collected" : row.status === "completed" ? "Ready for pickup" : row.status.replaceAll("_", " ")}</p>
                <button type="button" onClick={() => void refresh(row.id)} className="min-h-10 px-2 text-xs font-semibold text-white/70">Refresh</button>
              </div>
              <ol className="mt-2 grid grid-cols-3 gap-1 text-[10px] uppercase tracking-wide text-white/35">
                <li className={row.status === "awaiting_funds" || row.status === "pending_commit" ? "text-white" : ""}>Quoted</li>
                <li className={row.status === "completed" ? "text-[#d6ff4a]" : ""}>Reference</li>
                <li className={row.status === "paid_out" ? "text-[#d6ff4a]" : ""}>Paid out</li>
              </ol>
              {row.reference ? (
                <div className="mt-3 rounded-2xl bg-black px-3 py-4 text-center">
                  <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Give this to the clerk</p>
                  <p className="mt-2 font-mono text-3xl tracking-[0.18em]">{row.reference}</p>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(row.reference).then(() => toast.success("Reference copied."))}
                    className="mt-3 min-h-11 rounded-full bg-white px-4 text-sm font-semibold text-black"
                  >
                    Copy reference
                  </button>
                  <p className="mt-2 text-xs text-white/45">Cash exists when the location pays it out. paid_out means they did.</p>
                </div>
              ) : (
                <p className="mt-2 text-sm text-white/45">No reference yet. Their status read has to say completed. A quote is not a pickup code.</p>
              )}
              {row.amount ? <p className="mt-2 text-xs text-white/40">${row.amount} USDC</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
