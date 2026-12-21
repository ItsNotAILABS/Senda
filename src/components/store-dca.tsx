import { useState } from "react";
import type { DcaPlan } from "@/lib/dca-plan";
import { priceDca } from "@/lib/desk-rules";
import { quoteStore } from "@/lib/jup-quote";

export function StoreDca({ usd }: { usd: number }) {
  const [rounds, setRounds] = useState(2);
  const [days, setDays] = useState(7);
  const [strategy, setStrategy] = useState<"time" | "band">("time");
  const [low, setLow] = useState("1");
  const [high, setHigh] = useState("2");
  const [plan, setPlan] = useState<DcaPlan | null>(null);
  const [fault, setFault] = useState("");
  const [roundSol, setRoundSol] = useState("");

  async function price() {
    setRoundSol("");
    try {
      const next = await priceDca({
        data: {
          usd,
          rounds,
          everyDays: days,
          strategy,
          minUsd: strategy === "band" ? Number(low) : null,
          maxUsd: strategy === "band" ? Number(high) : null,
        },
      });
      if (!next.ok) throw new Error(next.error);
      setPlan(next);
      setFault("");
      const quote = await quoteStore({ data: { usd: next.perRound } });
      setRoundSol(quote.outAmount);
    } catch (error) {
      setPlan(null);
      setFault(error instanceof Error ? error.message : "That schedule is not a DCA.");
    }
  }

  return (
    <section className="mt-8 max-w-md rounded-[28px] border border-white/10 p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Jupiter DCA</p>
      <p className="mt-2 text-sm leading-relaxed text-white/55">Time-based buys a fixed amount every interval. A band does the same, but only while the price sits between a low and a high. Each round has to be at least $10. The CLI prices a round. It does not open Jupiter's vault, and it does not sign.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {[2, 4, 8].map((n) => (
          <button key={n} type="button" onClick={() => setRounds(n)} className={`h-9 rounded-full px-3 text-sm ${rounds === n ? "bg-white text-black" : "bg-white/10"}`}>{n} rounds</button>
        ))}
        {[1, 7, 30].map((n) => (
          <button key={n} type="button" onClick={() => setDays(n)} className={`h-9 rounded-full px-3 text-sm ${days === n ? "bg-white text-black" : "bg-white/10"}`}>{n}d</button>
        ))}
        <button type="button" onClick={() => setStrategy("time")} className={`h-9 rounded-full px-3 text-sm ${strategy === "time" ? "bg-white text-black" : "bg-white/10"}`}>Time</button>
        <button type="button" onClick={() => setStrategy("band")} className={`h-9 rounded-full px-3 text-sm ${strategy === "band" ? "bg-white text-black" : "bg-white/10"}`}>Price band</button>
      </div>
      {strategy === "band" ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <input value={low} onChange={(event) => setLow(event.target.value)} inputMode="decimal" aria-label="Band low" className="h-11 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
          <input value={high} onChange={(event) => setHigh(event.target.value)} inputMode="decimal" aria-label="Band high" className="h-11 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-sm outline-none" />
        </div>
      ) : null}
      <button type="button" onClick={() => void price()} className="mt-3 h-11 w-full rounded-full border border-white/15 text-sm">Price this schedule</button>
      {fault ? <p className="mt-3 text-sm text-white/55">{fault}</p> : null}
      {plan ? (
        <p className="mt-3 text-sm leading-relaxed text-white/70">
          {plan.rounds} rounds, every {plan.everySeconds / 86400} days. ${plan.perRound.toFixed(2)} each
          {plan.lastRound !== plan.perRound ? `, and $${plan.lastRound.toFixed(2)} on the last` : ""}.
          {plan.strategy === "band" ? ` Only while the price is $${plan.minUsd} to $${plan.maxUsd}.` : " It runs on the clock, not on a price."}
          {roundSol ? ` Jupiter CLI: one round is about ${roundSol} SOL.` : ""}
        </p>
      ) : null}
    </section>
  );
}
