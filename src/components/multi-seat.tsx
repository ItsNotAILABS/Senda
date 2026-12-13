import { useEffect, useState } from "react";
import { listWorkers } from "@/lib/agent-workspace";
import { mergeSeats, type Seat } from "@/lib/account-book";
import { armAccount, liveSeats, watchAccount } from "@/lib/wallets";
import { phantomAccounts } from "@/lib/phantom";
import { planLegs, readTradeSeats, writeTradeSeats, type TradeSeat } from "@/lib/seat-trade";
import { cn } from "@/lib/utils";

function mark(name: string) {
  const parts = name.replace(/[^a-zA-Z0-9 ]/g, "").trim().split(/\s+/);
  return (parts[0]?.slice(0, 1) || "W").toUpperCase() + (parts[1]?.slice(0, 1) || parts[0]?.slice(1, 2) || "").toUpperCase();
}

/** The order as a line of wallets. Checking one does not open it. */
export function SeatLine({
  links,
  usd,
  dense,
}: {
  links: Array<{ label?: string; address?: string; kind?: string }>;
  usd: number;
  dense?: boolean;
}) {
  const [seats, setSeats] = useState<Seat[]>([]);
  const [picked, setPicked] = useState<TradeSeat[]>([]);
  const [agents, setAgents] = useState<string[]>([]);

  const [pulse, setPulse] = useState(0);

  useEffect(() => {
    setPicked(readTradeSeats());
    const book = phantomAccounts().map((address, index) => ({ label: `Phantom ${index + 1}`, address, kind: "phantom" }));
    setSeats(mergeSeats([...links, ...book], liveSeats()).filter((row) => row.chain === "solana"));
    if (dense) return;
    setAgents(listWorkers().filter((row) => row.coffer?.address).map((row) => row.name));
  }, [links, dense, pulse]);

  useEffect(() => watchAccount(() => setPulse((n) => n + 1)), []);

  function toggle(row: Seat) {
    const has = picked.some((item) => item.address === row.address);
    const next = has
      ? picked.filter((item) => item.address !== row.address)
      : [...picked, { address: row.address, name: row.name, walletId: row.walletId }].slice(0, 8);
    if (!has) armAccount(row.address);
    setPicked(next);
    writeTradeSeats(next);
  }

  const plan = planLegs(usd, picked);
  const split = plan.ok && picked.length > 1;
  const each = plan.ok ? plan.legs[0].usd : 0;

  return (
    <section className={cn(dense ? "mb-2 rounded-md border border-[#3d4354] bg-[#131722] p-2" : "rounded-[22px] border border-white/10 bg-[#10131c] p-4")}>
      <div className="flex items-baseline justify-between gap-2">
        <p className={cn("uppercase tracking-[0.16em]", dense ? "text-[10px] text-[#787b86]" : "text-[11px] text-white/40")}>The line</p>
        <p className={cn("font-mono tabular-nums", dense ? "text-[10px] text-[#d1d4dc]" : "text-xs text-white/70")}>
          {split ? `$${each.toFixed(2)} × ${picked.length}` : "One wallet"}
        </p>
      </div>
      {seats.length === 0 ? (
        <p className={cn("mt-2", dense ? "text-[11px] text-[#787b86]" : "mt-3 text-sm text-white/50")}>Connect one wallet. The others stay closed until you tap them.</p>
      ) : (
        <div className="relative mt-3">
          <div className="absolute top-5 right-6 left-6 h-px bg-white/15" />
          {split ? <span className="seat-bead absolute top-4 size-2.5 rounded-full bg-[#d6ff4a] shadow-[0_0_14px_#d6ff4a]" /> : null}
          <ul className="relative flex gap-2 overflow-x-auto pb-1">
            {seats.slice(0, 8).map((row) => {
              const place = picked.findIndex((item) => item.address === row.address);
              const on = place >= 0;
              const first = on && place === 0;
              const signs = on || (picked.length === 0 && seats[0]?.address === row.address);
              return (
                <li key={row.key} className="min-w-[5.5rem] flex-1">
                  <button
                    type="button"
                    onClick={() => toggle(row)}
                    aria-pressed={on}
                    className={cn(
                      "flex w-full flex-col items-center rounded-2xl border px-2 py-2 text-center",
                      on || signs ? "border-[#d6ff4a]/70 bg-[#d6ff4a]/10" : "border-white/10 bg-black/30",
                    )}
                  >
                    <span className={cn(
                      "grid size-10 place-items-center rounded-full border font-mono text-[11px] font-semibold",
                      on || signs ? "border-[#d6ff4a] bg-[#d6ff4a] text-[#10140a]" : "border-white/20 bg-[#0c0f16] text-white/70",
                      first && split && "seat-live",
                    )}>
                      {mark(row.name)}
                    </span>
                    <span className={cn("mt-1.5 max-w-full truncate font-semibold", dense ? "text-[10px]" : "text-xs")}>{row.name}</span>
                    <span className={cn("font-mono tabular-nums", dense ? "text-[10px] text-[#d6ff4a]" : "text-[11px] text-[#d6ff4a]")}>
                      {on && split ? `$${each.toFixed(2)}` : signs ? "Signs" : "Not this one"}
                    </span>
                    <span className={cn("text-[9px] tracking-wide uppercase", signs ? "text-white/70" : "text-white/30")}>
                      {on && split ? (first ? "Signs first" : `Then ${place + 1}`) : signs ? "This wallet" : "Tap to add"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {dense ? null : (
        <p className="mt-3 text-sm text-white/55">
          {split
            ? "A market order walks this line. The first wallet signs. The next one is asked only after that. A second account in the same app waits until you switch to it."
            : "Leave a single wallet on and it signs the whole order, as it does now."}
        </p>
      )}
      {!dense && agents.length ? <p className="mt-2 text-sm text-white/40">{agents.join(", ")} stays on the agent desk. Not on this line.</p> : null}
    </section>
  );
}
