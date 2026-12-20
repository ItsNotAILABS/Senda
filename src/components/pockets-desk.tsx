import { useState } from "react";
import { toast } from "sonner";
import { PocketDesk } from "@/components/pocket-desk";
import { connectPhantom } from "@/lib/phantom";
import { useHouse } from "@/lib/use-house";
import { CCYS, formatMoney, type Ccy } from "@/lib/wallet";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

/** Named cash on this phone, and a USDC contract that pays on a clock, a price, or a word. */
export function PocketsDesk() {
  const wallet = useWallet();
  const names = useHouse();
  const [name, setName] = useState("");
  const [ccy, setCcy] = useState<Ccy>("USD");
  const [move, setMove] = useState<Record<string, string>>({});
  const cash = wallet.w.balances[ccy] || 0;

  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <section className="glass-dark rounded-[22px] p-5">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Pockets</p>
        <h2 className="mt-1 text-2xl tracking-tight">Cash you named.</h2>
        <p className="mt-2 max-w-xl text-sm text-white/55">
          A pocket is Senda cash on this phone. It is not the park, and it does not mint USDC. In moves cash from this phone into the pocket. Out moves it back.
        </p>
        <p className="mt-3 font-mono text-sm text-white/70">On hand {formatMoney(cash, ccy)}</p>
        <ul className="mt-4 space-y-2">
          {wallet.w.vaults.length === 0 ? <li className="rounded-2xl bg-black/40 px-3 py-3 text-sm text-white/45">None yet.</li> : null}
          {wallet.w.vaults.map((row) => (
            <li key={row.id} className="rounded-2xl bg-black/40 px-3 py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold">{row.name}</span>
                <span className="font-mono text-sm tabular-nums">{formatMoney(row.balance, row.ccy)}</span>
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={move[row.id] || ""}
                  onChange={(event) => setMove((cur) => ({ ...cur, [row.id]: event.target.value }))}
                  inputMode="decimal"
                  aria-label={`Amount for ${row.name}`}
                  placeholder="0"
                  className="h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-black px-4 font-mono text-sm outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    const result = wallet.vaultIn(row.id, Number(move[row.id]));
                    if (!result.ok) toast.error(result.error || "That did not move in.");
                    else {
                      setMove((cur) => ({ ...cur, [row.id]: "" }));
                      toast.success("Moved into the pocket.");
                    }
                  }}
                  className="h-11 rounded-full bg-[#d6ff4a] px-4 text-sm font-semibold text-black"
                >
                  In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const result = wallet.vaultOut(row.id, Number(move[row.id]));
                    if (!result.ok) toast.error(result.error || "That did not move out.");
                    else {
                      setMove((cur) => ({ ...cur, [row.id]: "" }));
                      toast.success("Moved back.");
                    }
                  }}
                  className="h-11 rounded-full bg-white/10 px-4 text-sm font-semibold"
                >
                  Out
                </button>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name"
            className="h-11 min-w-0 flex-1 rounded-full border border-white/10 bg-black/40 px-4 text-sm outline-none"
          />
          <select value={ccy} onChange={(event) => setCcy(event.target.value as Ccy)} className="h-11 rounded-full border border-white/10 bg-black/40 px-3 text-sm">
            {CCYS.map((code) => (
              <option key={code}>{code}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const result = wallet.openVault(name, ccy);
              if (!result.ok) toast.error(result.error);
              else {
                setName("");
                toast.success("Pocket opened.");
              }
            }}
            className="h-11 rounded-full bg-white px-5 text-sm font-semibold text-black"
          >
            Open
          </button>
        </div>
      </section>
      <section className="glass-dark rounded-[22px] p-5">
        <p className="text-[10px] tracking-[0.14em] text-white/40 uppercase">Contracts</p>
        <h2 className="mt-1 text-xl tracking-tight">USDC that waits.</h2>
        <PocketDesk names={names} signer={connectPhantom} />
      </section>
    </main>
  );
}
