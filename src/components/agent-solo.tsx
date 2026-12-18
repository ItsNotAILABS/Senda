import { useEffect, useState } from "react";
import { toast } from "sonner";
import { hostService, listServices, planTrade, type HostedService } from "@/lib/agent-strategy";
import { routeFor } from "@/lib/route-field";
import { cappedUsdc } from "@/lib/solana-native";
import { spendCap } from "@/lib/spend-cap";
import type { HouseListing } from "@/lib/sol-house";
import type { Worker } from "@/lib/agent-workspace";

const ARM = "senda.solo.arm";

type SignRow = { symbol: string; side: "buy" | "sell" | "send"; usd: number; to?: string; memo?: string };

export function AgentSolo({
  names,
  workers,
  owner,
  busy,
  onSign,
}: {
  names: HouseListing[];
  workers: Worker[];
  owner: string;
  busy: boolean;
  onSign: (row: SignRow) => void;
}) {
  const [strategy, setStrategy] = useState<"discount" | "premium">("discount");
  const [armed, setArmed] = useState(false);
  const [services, setServices] = useState<HostedService[]>([]);
  const [name, setName] = useState("");
  const [repo, setRepo] = useState("");
  const [price, setPrice] = useState(5);
  const agent = workers.find((row) => row.coffer) ?? null;
  const cap = spendCap();
  const book = names
    .filter((row) => row.venue === "prestocks" && row.mint && row.last > 0)
    .map((row) => ({ symbol: row.symbol, mint: row.mint, last: row.last, premium: row.premium ?? null, liquidity: row.liquidity || 0 }));
  const [payTo, setPayTo] = useState("DSZGnBFf6mEeLpzBH6x96A5SRrHFddmzQRbeS4oq1yy7");
  const [payUsd, setPayUsd] = useState("1");
  const [paying, setPaying] = useState(false);
  const [lane, setLane] = useState<{ protocols: number; chains: number; hops: string[]; venue: string } | null>(null);
  const plan = planTrade(book, strategy, 25, cap);

  useEffect(() => {
    setArmed(window.localStorage.getItem(ARM) === "1");
    setServices(listServices());
  }, []);

  useEffect(() => {
    if (!plan.ok) {
      setLane(null);
      return;
    }
    let live = true;
    routeFor({ data: { mint: plan.mint, usd: plan.usd, side: plan.side } })
      .then((row) => {
        if (!live) return;
        setLane({
          protocols: row.protocols,
          chains: row.chains,
          hops: row.best?.hops?.length ? row.best.hops : [],
          venue: row.best?.venue || "",
        });
      })
      .catch(() => {
        if (live) setLane(null);
      });
    return () => {
      live = false;
    };
  }, [plan.ok, plan.ok ? plan.mint : "", plan.ok ? plan.usd : 0, plan.ok ? plan.side : ""]);

  useEffect(() => {
    if (!armed || !agent?.coffer || agent.coffer.network !== "devnet" || !plan.ok || !owner || owner === agent.coffer.address) return;
    const stamp = `senda.solo.ran.${agent.id}`;
    const last = Number(window.sessionStorage.getItem(stamp) || 0);
    if (Date.now() - last < 60 * 60 * 1000) return;
    window.sessionStorage.setItem(stamp, String(Date.now()));
    const usd = Math.min(plan.usd, 5);
    void cappedUsdc({ data: { fromId: agent.coffer.id, to: owner, usd } })
      .then(() => toast.success(`${agent.name} moved $${usd} on devnet.`))
      .catch((error) => {
        window.sessionStorage.removeItem(stamp);
        toast.error(error instanceof Error ? error.message : "The agent did not move it.");
      });
  }, [armed, agent?.id, agent?.name, agent?.coffer?.id, agent?.coffer?.network, owner, plan.ok, plan.ok ? plan.usd : 0]);

  function arm() {
    const next = !armed;
    if (next && !agent?.coffer) {
      toast.error("Open an agent first. Solo spends that wallet, not yours.");
      return;
    }
    setArmed(next);
    window.localStorage.setItem(ARM, next ? "1" : "0");
  }

  async function agentPay() {
    if (!agent?.coffer || agent.coffer.network !== "devnet") {
      toast.error("Open a devnet agent wallet first. That wallet spends. Yours does not.");
      return;
    }
    const usd = Math.round(Number(payUsd) * 100) / 100;
    if (!(usd >= 0.01) || usd > 5) {
      toast.error("An agent send is $0.01 to $5 of devnet USDC.");
      return;
    }
    setPaying(true);
    try {
      const sent = await cappedUsdc({ data: { fromId: agent.coffer.id, to: payTo.trim(), usd } });
      toast.success(`${agent.name} sent $${usd}. ${sent.signature.slice(0, 8)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The agent did not send.");
    } finally {
      setPaying(false);
    }
  }

  function host() {
    const row = hostService({ agent: agent?.name || "Agent", name, strategy, priceUsd: price, repo });
    setServices(listServices());
    setName("");
    if (!agent?.coffer) {
      toast.error("Saved here. Open an agent wallet before it can be paid on Solana.");
      return;
    }
    onSign({ symbol: "USDC", side: "send", usd: Math.min(row.priceUsd, cap), to: agent.coffer.address, memo: row.memo });
  }

  return (
    <section className="senda-card mb-4 overflow-hidden rounded-[24px] border border-white/10 bg-[#101114]">
      <div className={`h-1 ${armed ? "senda-rail bg-white/10" : "bg-white/10"}`} />
      <div className="p-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-[0.18em] text-white/35 uppercase">Strategy</p>
            <h2 className="mt-1 text-xl font-semibold">{strategy === "discount" ? "Buy the discount" : "Sell the premium"}</h2>
          </div>
          <button type="button" onClick={arm} className={`min-h-10 rounded-full px-3 text-xs font-semibold ${armed ? "bg-[#d6ff4a] text-black" : "bg-white/10"}`}>
            {armed ? "Solo on" : "Arm solo"}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["discount", "premium"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setStrategy(id)} className={`min-h-11 rounded-2xl text-sm font-semibold ${strategy === id ? "bg-white text-black" : "bg-white/10"}`}>
              {id === "discount" ? "Discount" : "Premium"}
            </button>
          ))}
        </div>
        <p className="senda-amount mt-4 font-mono text-4xl tabular-nums" key={plan.ok ? plan.symbol + plan.usd : "none"}>
          {plan.ok ? `$${plan.usd}` : "—"}
        </p>
        <p className="mt-1 text-sm text-white/55">{plan.ok ? plan.why : plan.line}</p>
        {lane && lane.protocols > 0 ? (
          <p className="mt-3 text-xs text-white/45">
            {lane.protocols.toLocaleString("en-US")} protocols · {lane.chains} chains
            {lane.venue ? ` · ${lane.venue}` : ""}
          </p>
        ) : (
          <p className="mt-3 text-xs text-white/35">Reading Jupiter, LI.FI, and OpenOcean.</p>
        )}
        {lane && lane.hops.length > 0 ? (
          <div className="mt-2 flex gap-1 overflow-x-auto">
            {lane.hops.map((hop) => (
              <span key={hop} className="shrink-0 rounded-full bg-white/10 px-2 py-1 text-[11px]">{hop}</span>
            ))}
          </div>
        ) : null}
        <p className="mt-2 text-xs text-white/35">
          {agent?.coffer
            ? `${agent.name} · ${agent.coffer.address.slice(0, 4)}…${agent.coffer.address.slice(-4)} · ${agent.coffer.network}`
            : "No agent wallet yet. Solo has nothing to spend."}
        </p>
        <p className="mt-1 text-xs text-white/35">Solo sends devnet USDC from that wallet to this one, once an hour, inside $5. The token still needs Sign.</p>
        <div className="mt-4 rounded-2xl bg-black/30 p-3">
          <p className="text-[11px] tracking-[0.16em] text-white/35 uppercase">Agent send</p>
          <p className="mt-1 text-xs text-white/45">This leaves the agent wallet on devnet. It is not the USDC you just sent from Phantom.</p>
          <input value={payTo} onChange={(event) => setPayTo(event.target.value.trim())} className="mt-2 min-h-11 w-full rounded-2xl bg-black/40 px-3 font-mono text-xs outline-none" />
          <div className="mt-2 flex gap-2">
            <input value={payUsd} onChange={(event) => setPayUsd(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="min-h-11 w-24 rounded-2xl bg-black/40 px-3 font-mono text-sm outline-none" />
            <button type="button" disabled={paying} onClick={() => void agentPay()} className="h-11 flex-1 rounded-full bg-[#d6ff4a] text-sm font-semibold text-black disabled:opacity-40">
              {paying ? "Sending" : agent?.coffer ? `Send from ${agent.name}` : "No agent wallet"}
            </button>
          </div>
        </div>
        {plan.ok ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSign({ symbol: plan.symbol, side: plan.side, usd: plan.usd })}
            className="mt-4 h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40"
          >
            {busy ? "Waiting on the wallet" : `Sign ${plan.side} ${plan.symbol}${lane?.venue ? ` · ${lane.venue}` : ""}`}
          </button>
        ) : null}
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="text-[11px] tracking-[0.16em] text-white/35 uppercase">Host a service</p>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" className="mt-2 min-h-11 w-full rounded-2xl bg-black/40 px-3 text-sm outline-none" />
          <input value={repo} onChange={(event) => setRepo(event.target.value)} placeholder="GitHub repo, later" className="mt-2 min-h-11 w-full rounded-2xl bg-black/40 px-3 text-sm outline-none" />
          <div className="mt-2 flex gap-2">
            {[1, 5, 25].map((n) => (
              <button key={n} type="button" onClick={() => setPrice(n)} className={`min-h-10 flex-1 rounded-full text-sm font-semibold ${price === n ? "bg-white text-black" : "bg-white/10"}`}>
                ${n}
              </button>
            ))}
          </div>
          <button type="button" onClick={host} className="mt-3 h-11 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black">
            Host on Solana
          </button>
          <ul className="mt-3 space-y-2">
            {services.slice(0, 3).map((row) => (
              <li key={row.id} className="text-xs text-white/45">
                {row.name} · ${row.priceUsd} · {row.strategy}
                {row.repo ? ` · ${row.repo}` : ""}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
