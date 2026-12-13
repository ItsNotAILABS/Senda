import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { toast } from "sonner";
import { cashStatus, peerRails, sendToPerson, takeBack, type PeerRail } from "@/lib/peer-cash";
import { payUsdc } from "@/lib/solana-pay";
import { spendCap } from "@/lib/spend-cap";
import { useWalletCtx } from "@/lib/wallet-context";

const CLAIM = ["Social", "Email"] as const;

const FALLBACK: PeerRail[] = [
  { id: "venmo", currencies: ["USD"], hint: "Venmo username" },
  { id: "cashapp", currencies: ["USD"], hint: "$cashtag" },
  { id: "zelle", currencies: ["USD"], hint: "Zelle email" },
  { id: "revolut", currencies: ["USD"], hint: "Revtag" },
  { id: "wise", currencies: ["USD"], hint: "Wisetag" },
  { id: "paypal", currencies: ["USD"], hint: "paypal.me name" },
  { id: "chime", currencies: ["USD"], hint: "Chime $tag" },
  { id: "monzo", currencies: ["GBP"], hint: "Monzo.me name" },
  { id: "upi", currencies: ["INR"], hint: "UPI id" },
  { id: "xmoney", currencies: ["USD"], hint: "X username" },
];

function title(id: string): string {
  if (id === "cashapp") return "Cash App";
  if (id === "xmoney") return "X Money";
  if (id === "upi") return "UPI";
  return id.slice(0, 1).toUpperCase() + id.slice(1);
}

export function PayDesk() {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [amount, setAmount] = useState("50");
  const [mode, setMode] = useState<"handle" | "wallet">("handle");
  const [rails, setRails] = useState<PeerRail[]>(FALLBACK);
  const [rail, setRail] = useState("venmo");
  const [who, setWho] = useState("");
  const [quiet, setQuiet] = useState(false);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [sale, setSale] = useState<{ depositId: string; txHash: string; state: string; line: string } | null>(null);

  const cap = spendCap();
  const usd = Math.round(Number(amount) * 100) / 100;
  const walletOk = mode === "wallet" && isAddress(who);
  const handleOk = mode === "handle" && who.trim().length > 1;
  const ready = usd >= 1 && (mode === "wallet" ? usd <= cap && walletOk : handleOk);
  const picked = rails.find((row) => row.id === rail);

  useEffect(() => {
    let live = true;
    void peerRails()
      .then((rows) => {
        if (live && rows.length) setRails(rows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!sale?.depositId || sale.state === "delivered" || sale.state === "returned") return;
    let live = true;
    const pull = () => {
      void cashStatus(sale.depositId)
        .then((next) => {
          if (live) setSale((prev) => (prev ? { ...prev, state: next.state, line: next.line } : prev));
        })
        .catch(() => undefined);
    };
    const id = window.setInterval(pull, 12_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [sale?.depositId, sale?.state]);

  async function pay() {
    if (!owner) {
      toast.error("Connect the wallet that pays.");
      return;
    }
    if (usd > cap) {
      toast.error(`That is over the $${cap} cap.`);
      return;
    }
    if (!ready) {
      toast.error("Enter at least $1 and who it is for.");
      return;
    }
    setBusy(true);
    setLink("");
    try {
      if (mode === "wallet") {
        const done = await payUsdc({ owner, to: who.trim(), usd, memo: quiet ? undefined : "Senda pay" });
        toast.success(`Sent $${usd.toFixed(2)}. ${done.signature.slice(0, 8)}…`);
        return;
      }
      const platform = rail === "Email" ? "zelle" : rail === "Social" ? "xmoney" : rail.toLowerCase();
      const currency = picked?.currencies.includes("USD") ? "USD" : picked?.currencies[0] || (platform === "monzo" ? "GBP" : platform === "upi" ? "INR" : platform === "alipay" ? "CNY" : "USD");
      const done = await sendToPerson({ usd, platform, payee: who.trim(), currency, solanaOwner: owner });
      setSale({
        depositId: done.depositId,
        txHash: done.txHash,
        state: "awaiting-buyer",
        line: `USDC is in Peer's escrow. A buyer pays ${who.trim()} on ${title(platform)}. They do not open a wallet.`,
      });
      toast.success("The payout is open. They get it in that app.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The cash-out did not open.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-4 pb-28 text-white">
      <p className="text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Pay</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Send to a handle.</h1>
      <p className="mt-2 text-sm leading-relaxed text-white/55">You sign. They just receive it in the app you pick. No wallet on their side, and no crypto to learn.</p>
      <section className="mt-4 rounded-[28px] border border-white/10 bg-[#10131c] p-4">
        <div className="flex items-center justify-between text-[11px] tracking-[0.14em] text-white/40 uppercase">
          <span>Amount</span>
          <span>{mode === "wallet" ? "USDC · Solana" : "USDC · Solana"}</span>
        </div>
        <label className="mt-2 flex items-center gap-1">
          <span className="font-mono text-3xl text-white/40">$</span>
          <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ""))} className="w-full bg-transparent font-mono text-5xl outline-none" />
        </label>
        <div className="mt-4 flex rounded-full bg-black/40 p-1">
          <button type="button" onClick={() => setMode("handle")} className={`h-10 flex-1 rounded-full text-sm font-semibold ${mode === "handle" ? "bg-white text-black" : "text-white/60"}`}>Handle or email</button>
          <button type="button" onClick={() => setMode("wallet")} className={`h-10 flex-1 rounded-full text-sm font-semibold ${mode === "wallet" ? "bg-white text-black" : "text-white/60"}`}>Wallet</button>
        </div>
        {mode === "handle" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {CLAIM.map((name) => (
              <button key={name} type="button" onClick={() => setRail(name)} className={`h-8 rounded-full px-3 text-xs font-semibold ${rail === name ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white/70"}`}>{name}</button>
            ))}
            {rails.map((row) => (
              <button key={row.id} type="button" onClick={() => setRail(row.id)} className={`h-8 rounded-full px-3 text-xs font-semibold ${rail === row.id ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white/70"}`}>{title(row.id)}</button>
            ))}
          </div>
        ) : null}
        <input
          value={who}
          onChange={(event) => setWho(event.target.value)}
          placeholder={mode === "wallet" ? "Solana address" : picked?.hint || (rail === "Email" ? "name@email.com" : "@handle")}
          className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none"
        />
        {mode === "handle" || mode === "wallet" ? (
          <button type="button" onClick={() => setQuiet((on) => !on)} className={`mt-3 flex w-full items-center justify-between rounded-2xl border px-3 py-3 text-left ${quiet ? "border-[#d6ff4a]/50" : "border-white/10"}`}>
            <span>
              <span className="block text-sm font-semibold">Pay privately</span>
              <span className="mt-1 block text-xs text-white/45">The claim link carries no name.</span>
            </span>
            <span className={`h-6 w-11 rounded-full ${quiet ? "bg-[#d6ff4a]" : "bg-white/15"}`} />
          </button>
        ) : null}
        <button type="button" disabled={busy || !ready} onClick={() => void pay()} className="mt-3 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Waiting on the wallet" : ready ? `Pay $${usd.toFixed(2)}` : "Enter a handle"}
        </button>
        <p className="mt-2 text-[11px] leading-relaxed text-white/35">Phantom moves the USDC if it is still on Solana. MetaMask signs the Peer escrow on Base. A buyer then pays that Venmo, Cash App, Zelle, or the other account. Email uses Zelle. A social handle uses X Money. A raw debit-card number is not a rail Peer can pay.</p>
      </section>
      {link ? (
        <section className="mt-3 rounded-[28px] border border-[#d6ff4a]/40 bg-[#10140c] p-4">
          <p className="text-[11px] tracking-[0.14em] text-[#d6ff4a] uppercase">Claim link</p>
          <p className="mt-2 break-all font-mono text-xs text-white/80">{link}</p>
          <button type="button" onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success("Link copied."))} className="mt-3 h-11 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black">Copy claim link</button>
        </section>
      ) : null}
      {sale ? (
        <section className="mt-3 rounded-[28px] border border-[#d6ff4a]/40 bg-[#10140c] p-4">
          <p className="text-[11px] tracking-[0.14em] text-[#d6ff4a] uppercase">{sale.state}</p>
          <p className="mt-2 text-sm text-white/75">{sale.line}</p>
          <a className="mt-2 block truncate font-mono text-[11px] text-[#d6ff4a]" href={`https://basescan.org/tx/${sale.txHash}`} target="_blank" rel="noreferrer">{sale.txHash}</a>
          {sale.state !== "delivered" ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void takeBack(sale.depositId)
                  .then(() => {
                    setSale({ ...sale, state: "returned", line: "The unsold USDC is back in the Base wallet." });
                    toast.success("USDC returned.");
                  })
                  .catch((error) => toast.error(error instanceof Error ? error.message : "The return did not sign."))
                  .finally(() => setBusy(false));
              }}
              className="mt-3 h-11 w-full rounded-full border border-white/15 text-sm font-semibold"
            >
              Take the USDC back
            </button>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function isAddress(value: string): boolean {
  try {
    return Boolean(new PublicKey(value.trim()));
  } catch {
    return false;
  }
}
