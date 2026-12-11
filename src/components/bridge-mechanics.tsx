import { bridgeMove } from "@/lib/bridge-mechanics";

const PAIRS = [
  ["solana", "solana"],
  ["solana", "base"],
  ["solana", "ethereum"],
  ["solana", "arbitrum"],
  ["solana", "optimism"],
  ["solana", "bnb"],
  ["ethereum", "base"],
  ["ethereum", "solana"],
  ["base", "solana"],
] as const;

/** The three ways USDC leaves a chain on this desk. No fourth is invented. */
export function BridgeMechanics() {
  return (
    <section className="mt-4 rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/45 uppercase">Mechanics</p>
      <h3 className="mt-1 text-lg font-semibold">A bridge is not a send</h3>
      <ul className="mt-3 space-y-2 text-sm text-white/70">
        <li>Same chain: one signature. The USDC never leaves that network.</li>
        <li>Into Solana: the same burn and mint, in the other direction. Native USDC would arrive on Solana. This desk does not submit that mint, so it will not start the burn.</li>
        <li>Solver: LI.FI, Relay, deBridge, or Mayan quotes an amount. One source signature. The other side arrives later, and a quote more than 5% light is refused.</li>
      </ul>
      <ul className="mt-4 divide-y divide-white/10">
        {PAIRS.map(([from, to]) => {
          const move = bridgeMove(from, to);
          return (
            <li key={`${from}-${to}`} className="py-3">
              <p className="font-semibold">{from} → {to}</p>
              <p className="mt-1 text-sm text-white/55">{move.line}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
