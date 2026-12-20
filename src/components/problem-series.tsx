import { useState } from "react";
import { toast } from "sonner";
import { freezeDesk, liftFreeze, readFreeze } from "@/lib/desk-freeze";

const SERIES = [
  {
    n: "01",
    title: "The phone is in someone else’s hand",
    body: "A bank card freezes. A normal wallet does not. Freeze stops the next buy, sell, agent, and send from this app. It does not freeze Phantom. A thief who leaves Senda still has that wallet.",
    post: "The phone is in someone else’s hand. A bank card freezes. A normal wallet does not. Senda freezes the desk: the next buy, sell, agent, and send does not open. It does not freeze Phantom. That is the part the other announcement leaves out.",
  },
  {
    n: "02",
    title: "The key is not on the screen",
    body: "The long-term address is not the trading address. This page does not print the key. A trade cannot spend the hold.",
    post: "The key is not on the screen. The long-term address is not the trading address. A trade cannot spend the hold.",
  },
  {
    n: "03",
    title: "An agent is not a blank check",
    body: "An agent spends inside a cap you already set. Freeze cuts what the cap had left. The promise does not survive the freeze.",
    post: "An agent is not a blank check. It spends inside a cap. Freeze cuts what the cap had left.",
  },
] as const;

/** The problem series. Each card is a control, not a thread. */
export function ProblemSeries() {
  const [frozen, setFrozen] = useState(() => readFreeze() != null);

  function press() {
    if (frozen) {
      liftFreeze();
      setFrozen(false);
      toast.success("The desk is open. The next signature can ask the wallet.");
      return;
    }
    freezeDesk();
    setFrozen(true);
    toast.success("The desk is frozen. Senda will not open a signature.");
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Problems</p>
      <h2 className="mt-1 text-2xl tracking-tight">Lose the phone. Keep the next signature.</h2>
      <button
        type="button"
        onClick={press}
        className={`mt-4 min-h-12 w-full rounded-full text-sm font-semibold ${frozen ? "bg-[#ff5d73] text-[#2a060c]" : "bg-[#d6ff4a] text-[#10140a]"}`}
      >
        {frozen ? "Frozen. Open the desk" : "Freeze the desk"}
      </button>
      <p className="mt-2 text-xs leading-relaxed text-white/45">
        {frozen
          ? "Buys, sells, agent signatures, and sends from this app are refused. Phantom is still Phantom."
          : "One press. It stops this app from asking the wallet. It does not move funds, and it does not freeze a wallet Senda does not hold."}
      </p>
      <ol className="mt-4 space-y-2">
        {SERIES.map((row) => (
          <li key={row.n} className="rounded-2xl border border-white/10 bg-black/30 p-3">
            <p className="font-mono text-[11px] text-[#d6ff4a]">{row.n}</p>
            <p className="mt-1 text-sm font-semibold">{row.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-white/55">{row.body}</p>
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(row.post).then(() => toast.success("Copied. It is ready to post."))}
              className="mt-2 text-xs font-semibold text-[#d6ff4a]"
            >
              Copy this one
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
