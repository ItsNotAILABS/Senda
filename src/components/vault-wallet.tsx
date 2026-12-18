import { useEffect, useState } from "react";
import { toast } from "sonner";
import { cardTail, MOVE_TOKENS } from "@/lib/money-tail";
import { agentTransfer, houseSend, nativeDesk } from "@/lib/solana-native";
import { houseUsdc } from "@/lib/house-send";

type Desk = { house: string; houseSol: number; spendOpen: boolean };

/** Two signers. Phantom is the user's key. The CLI is the devnet key for the house and for an agent. */
export function VaultWallet() {
  const [desk, setDesk] = useState<Desk | null>(null);
  const [note, setNote] = useState("Reading the devnet key.");
  const [to, setTo] = useState("");
  const [sol, setSol] = useState("0.01");
  const [usd, setUsd] = useState("1");
  const [agent, setAgent] = useState("");
  const [busy, setBusy] = useState<"house" | "usdc" | "agent" | "">("");

  useEffect(() => {
    let on = true;
    nativeDesk()
      .then((row) => {
        if (!on) return;
        setDesk({ house: row.house, houseSol: row.houseSol, spendOpen: row.spendOpen });
        setNote(row.spendOpen ? "Draw on the program is open." : "Draw on the program is closed. A SOL transfer from this key can still be signed.");
      })
      .catch((error) => on && setNote(error instanceof Error ? error.message : "The CLI key did not answer."));
    return () => {
      on = false;
    };
  }, []);

  async function sendHouse() {
    setBusy("house");
    try {
      const sent = await houseSend({ data: { to: to.trim(), sol: Number(sol) } });
      setDesk((cur) => (cur ? { ...cur, houseSol: sent.houseSol } : cur));
      toast.success(`Devnet SOL signed. ${sent.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The CLI did not send.");
    } finally {
      setBusy("");
    }
  }

  async function sendUsdc() {
    setBusy("usdc");
    try {
      const sent = await houseUsdc({ data: { to: to.trim(), usd: Number(usd) } });
      toast.success(`Devnet USDC signed. ${sent.signature.slice(0, 8)}… The mint is not mainnet USDC.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The CLI did not send USDC.");
    } finally {
      setBusy("");
    }
  }
  async function sendAgent() {
    setBusy("agent");
    try {
      const sent = await agentTransfer({ data: { fromId: agent.trim(), to: to.trim(), sol: Number(sol) } });
      toast.success(`Agent key signed. ${sent.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The agent key did not send.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Senda wallet</p>
      <h2 className="mt-1 text-lg font-semibold">Two keys. Neither holds the other.</h2>
      <p className="mt-2 text-sm text-white/55">
        Phantom is the user wallet. It signs mainnet, including a card load and the tokens listed below. This key is the Solana CLI on devnet. It signs 0.01 to 0.25 SOL, or $0.01 to $5 of devnet USDC, for the house. An agent wallet signs SOL when Coffer exports that key. The seed is not shown here. JUP, BONK, and the rest are not CLI sends.
      </p>
      <p className="mt-3 font-mono text-xs text-white/70">{desk ? `${desk.house} · ${desk.houseSol.toFixed(4)} SOL` : note}</p>
      <p className="mt-1 text-xs text-white/40">{desk ? note : ""}</p>
      <label className="mt-3 block text-xs text-white/45">
        Where it goes
        <input value={to} onChange={(event) => setTo(event.target.value.trim())} placeholder="Devnet address" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 font-mono text-xs text-white" />
      </label>
      <label className="mt-2 block text-xs text-white/45">
        SOL
        <input value={sol} onChange={(event) => setSol(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 font-mono text-sm text-white" />
      </label>
      <label className="mt-2 block text-xs text-white/45">
        Devnet USDC
        <input value={usd} onChange={(event) => setUsd(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 font-mono text-sm text-white" />
      </label>
      <button type="button" disabled={busy !== ""} onClick={() => void sendHouse()} className="mt-3 h-11 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black disabled:opacity-40">
        {busy === "house" ? "Waiting on the CLI" : "Sign SOL from the house key"}
      </button>
      <button type="button" disabled={busy !== ""} onClick={() => void sendUsdc()} className="mt-2 h-11 w-full rounded-full border border-white/15 text-sm font-semibold text-white disabled:opacity-40">
        {busy === "usdc" ? "Waiting on the CLI" : "Sign devnet USDC from the house key"}
      </button>
      <label className="mt-4 block text-xs text-white/45">
        Agent wallet
        <input value={agent} onChange={(event) => setAgent(event.target.value.trim())} placeholder="wal_…" className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-black px-3 font-mono text-xs text-white" />
      </label>
      <button type="button" disabled={busy !== "" || !agent.startsWith("wal_")} onClick={() => void sendAgent()} className="mt-2 h-11 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
        {busy === "agent" ? "Waiting on the agent key" : "Sign from the agent key"}
      </button>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {(["mpay", "solcard", "pintopay"] as const).map((id) => {
          const tail = cardTail(id);
          return (
            <p key={id} className="rounded-2xl bg-black/30 px-3 py-2 text-xs text-white/55">
              <span className="block font-semibold text-white/80">{id}</span>
              {tail.line}
            </p>
          );
        })}
      </div>
      <ul className="mt-4 divide-y divide-white/10">
        {MOVE_TOKENS.map((row) => (
          <li key={row.symbol} className="py-2">
            <p className="text-sm font-semibold">{row.symbol}</p>
            <p className="font-mono text-[10px] text-white/35">{row.mint}</p>
            <p className="text-xs text-white/45">{row.line}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
