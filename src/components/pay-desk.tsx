import { useEffect, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { toast } from "sonner";
import { cashStatus, peerChains, peerRails, sendToPerson, takeBack, theyReceive, type PeerRail } from "@/lib/peer-cash";
import { payUsdc } from "@/lib/solana-pay";
import { spendCap } from "@/lib/spend-cap";
import { useWalletCtx } from "@/lib/wallet-context";

const SPEEDS = [
  { id: "standard", label: "Standard", bps: 0, line: "At the market rate." },
  { id: "faster", label: "Faster", bps: 50, line: "They get a little less. It fills sooner." },
  { id: "fastest", label: "Fastest", bps: 100, line: "Fills sooner. They get about 1% less." },
] as const;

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

function mark(id: string): string {
  if (id === "xmoney") return "X";
  if (id === "cashapp") return "$";
  if (id === "upi") return "₹";
  return title(id).slice(0, 1);
}

export function PayDesk() {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [amount, setAmount] = useState("50");
  const [mode, setMode] = useState<"handle" | "wallet">("handle");
  const [rails, setRails] = useState<PeerRail[]>(FALLBACK);
  const [rail, setRail] = useState("xmoney");
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]["id"]>("standard");
  const [chains, setChains] = useState<string[]>([]);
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
    void peerChains()
      .then((names) => {
        if (live && names.length) setChains(names);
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
      const done = await sendToPerson({ usd, platform, payee: who.trim(), currency, solanaOwner: owner, premiumBps: SPEEDS.find((row) => row.id === speed)?.bps ?? 0 });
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

  const speedRow = SPEEDS.find((row) => row.id === speed) ?? SPEEDS[0];
  const they = theyReceive(usd || 0, speedRow.bps);
  const ordered = [...rails].sort((a, b) => Number(b.id === "xmoney") - Number(a.id === "xmoney"));

  return (
    <div className="mx-auto w-full max-w-lg px-4 pt-5 pb-28 text-white">
      <p className="text-[11px] tracking-[0.18em] text-[#d6ff4a] uppercase">Pay</p>
      <h1 className="mt-1 text-[2rem] leading-none font-semibold tracking-tight">Send dollars to an app.</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/50">You sign USDC. They get it in the app you pick. Their handle is the address.</p>

      <section className="mt-5 overflow-hidden rounded-[32px] border border-white/10 bg-[#0c0e14]">
        <div className="px-5 pt-5">
          <div className="flex items-center justify-between text-[11px] tracking-[0.16em] text-white/35 uppercase">
            <span>You send</span>
            <span>{mode === "wallet" ? "USDC on Solana" : "USDC on Base"}</span>
          </div>
          <label className="mt-1 flex items-baseline gap-1">
            <span className="font-mono text-3xl text-white/30">$</span>
            <input inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ""))} className="w-full bg-transparent font-mono text-6xl tracking-tight outline-none" />
          </label>
          <div className="mt-3 flex gap-2">
            {["10", "25", "50", "100"].map((n) => (
              <button key={n} type="button" onClick={() => setAmount(n)} className={`h-8 flex-1 rounded-full text-xs font-semibold ${amount === n ? "bg-white text-black" : "bg-white/8 text-white/60"}`}>
                ${n}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex gap-1 px-3">
          <button type="button" onClick={() => setMode("handle")} className={`h-11 flex-1 rounded-full text-sm font-semibold ${mode === "handle" ? "bg-white text-black" : "text-white/50"}`}>To an app</button>
          <button type="button" onClick={() => setMode("wallet")} className={`h-11 flex-1 rounded-full text-sm font-semibold ${mode === "wallet" ? "bg-white text-black" : "text-white/50"}`}>To a wallet</button>
        </div>

        {mode === "handle" ? (
          <div className="mt-4 grid grid-cols-4 gap-2 px-4">
            {ordered.map((row) => {
              const on = rail === row.id;
              return (
                <button key={row.id} type="button" onClick={() => setRail(row.id)} className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 ${on ? "border-[#d6ff4a] bg-[#d6ff4a]/10" : "border-white/10 bg-white/[0.03]"}`}>
                  <span className={`grid size-9 place-items-center rounded-full text-sm font-semibold ${on ? "bg-[#d6ff4a] text-black" : "bg-white/10 text-white"}`}>{mark(row.id)}</span>
                  <span className="max-w-full truncate text-[10px] font-medium text-white/70">{title(row.id)}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="px-4 pt-4">
          <label className="block">
            <span className="text-[11px] tracking-[0.14em] text-white/35 uppercase">{mode === "wallet" ? "Address" : title(rail)}</span>
            <input
              value={who}
              onChange={(event) => setWho(event.target.value)}
              placeholder={mode === "wallet" ? "Solana address" : picked?.hint || "Their handle"}
              className="mt-1.5 h-14 w-full rounded-2xl border border-white/10 bg-black/40 px-4 text-base outline-none"
            />
          </label>
        </div>

        {mode === "handle" ? (
          <div className="mt-4 space-y-2 px-4">
            {SPEEDS.map((row) => {
              const on = speed === row.id;
              const got = theyReceive(usd || 0, row.bps);
              return (
                <button key={row.id} type="button" onClick={() => setSpeed(row.id)} className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left ${on ? "border-[#7dffa1]/50 bg-[#10281c]" : "border-white/10"}`}>
                  <span>
                    <span className="block text-sm font-semibold">{row.label}</span>
                    <span className="mt-0.5 block text-[12px] text-white/45">{row.line}</span>
                  </span>
                  <span className="font-mono text-lg tabular-nums">${got.toFixed(2)}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="mx-4 mt-4 rounded-2xl bg-white/[0.04] px-4 py-3">
          <div className="flex items-end justify-between">
            <div>
              <p className="text-[11px] tracking-[0.14em] text-white/35 uppercase">{mode === "handle" ? "They get" : "They receive"}</p>
              <p className="mt-1 font-mono text-3xl tabular-nums">${(mode === "handle" ? they : usd || 0).toFixed(2)}</p>
            </div>
            <p className="pb-1 text-right text-[12px] text-white/45">{mode === "handle" ? `You send ${usd > 0 ? usd.toFixed(2) : "0"} USDC` : "Same dollars. Solana USDC."}</p>
          </div>
        </div>

        <button type="button" onClick={() => setQuiet((on) => !on)} className="mx-4 mt-3 flex w-[calc(100%-2rem)] items-center justify-between rounded-2xl border border-white/10 px-4 py-3 text-left">
          <span>
            <span className="block text-sm font-semibold">Private</span>
            <span className="mt-0.5 block text-[12px] text-white/40">The memo carries no name.</span>
          </span>
          <span className={`relative h-7 w-12 rounded-full ${quiet ? "bg-[#d6ff4a]" : "bg-white/15"}`}>
            <span className={`absolute top-0.5 size-6 rounded-full bg-black transition-transform ${quiet ? "translate-x-5" : "translate-x-0.5"}`} />
          </span>
        </button>

        <div className="p-4">
          <button type="button" disabled={busy || !ready} onClick={() => void pay()} className="h-14 w-full rounded-full bg-[#d6ff4a] text-base font-semibold text-black disabled:opacity-40">
            {busy ? "Waiting on the wallet" : ready ? `Pay $${usd.toFixed(2)}` : mode === "wallet" ? "Enter an address" : "Enter their handle"}
          </button>
          <p className="mt-3 text-center text-[11px] leading-relaxed text-white/30">
            {mode === "handle"
              ? `${title(rail)} pays them in that app. A buyer settles the dollars. You still sign the USDC. ${chains.length ? `Can start from ${chains.slice(0, 4).join(", ")}.` : ""}`
              : "This is a Solana USDC send. The wallet signs it. Nothing else moves."}
          </p>
        </div>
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
