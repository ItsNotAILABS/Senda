import { useState } from "react";
import { toast } from "sonner";
import { planMove, type MoveOrder, type Seat } from "@/lib/move-service";
import { cliMove } from "@/lib/solana-native";

const SEATS: { id: Seat; label: string }[] = [
  { id: "user", label: "Your wallet" },
  { id: "house", label: "House" },
  { id: "agent", label: "Agent" },
];

const ORDERS: { id: MoveOrder; label: string }[] = [
  { id: "send-sol", label: "Send SOL" },
  { id: "send-usdc", label: "Send USDC" },
  { id: "market", label: "Market" },
  { id: "limit", label: "Limit" },
  { id: "twap", label: "TWAP" },
];

/** One service. It does not replace the ticket. */
export function MoveService() {
  const [seat, setSeat] = useState<Seat>("user");
  const [order, setOrder] = useState<MoveOrder>("send-sol");
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("0.05");
  const [busy, setBusy] = useState(false);
  const plan = planMove(seat, order);

  async function go() {
    if (!plan.ok || plan.signer !== "cli") return;
    setBusy(true);
    try {
      const sent = await cliMove({ data: { order: order === "send-usdc" ? "send-usdc" : "send-sol", to: to.trim(), amount: Number(amount) } });
      toast.success(`CLI signed. ${sent.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The CLI did not sign.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Move</p>
      <h2 className="mt-1 text-lg font-semibold">One service. The ticket stays the ticket.</h2>
      <div className="mt-3 flex flex-wrap gap-1">
        {SEATS.map((row) => (
          <button key={row.id} type="button" onClick={() => setSeat(row.id)} className={`min-h-9 rounded-full px-3 text-xs font-semibold ${seat === row.id ? "bg-white text-black" : "bg-white/10"}`}>
            {row.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {ORDERS.map((row) => (
          <button key={row.id} type="button" onClick={() => setOrder(row.id)} className={`min-h-9 rounded-full px-3 text-xs font-semibold ${order === row.id ? "bg-white text-black" : "bg-white/10"}`}>
            {row.label}
          </button>
        ))}
      </div>
      <p className={`mt-3 text-sm leading-snug ${plan.ok ? "text-white/70" : "text-[#ffb020]"}`}>{plan.ok ? plan.line : plan.why}</p>
      {plan.ok && plan.signer === "cli" ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_auto]">
          <input value={to} onChange={(e) => setTo(e.target.value.trim())} placeholder="Receiver address" spellCheck={false} className="h-11 rounded-xl border border-white/10 bg-black/40 px-3 font-mono text-xs outline-none" />
          <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="Amount" className="h-11 rounded-xl border border-white/10 bg-black/40 px-3 font-mono text-sm outline-none" />
          <button type="button" disabled={busy || to.length < 32} onClick={() => void go()} className="h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-40">
            {busy ? "Signing" : "Sign with the CLI"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
