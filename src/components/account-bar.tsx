import { useEffect, useState } from "react";
import { activeSeat, mergeSeats, type Seat } from "@/lib/account-book";
import { chooseAccount, chosenAccount, liveSeats, rememberWallet, type LiveSeat, type WalletId } from "@/lib/wallets";
import { cn } from "@/lib/utils";

/** The accounts this browser can see. Picking one does not drop the others. */
export function AccountBar({
  links,
  onPick,
}: {
  links: Array<{ label?: string; address?: string; kind?: string }>;
  onPick?: (address: string) => void;
}) {
  const [tick, setTick] = useState(0);
  const [chosen, setChosen] = useState(() => (typeof sessionStorage === "undefined" ? "" : chosenAccount()));
  const [live, setLive] = useState<LiveSeat[]>([]);
  const seats = mergeSeats(links, live);
  const current = activeSeat(seats, chosen);

  useEffect(() => {
    const phantom = (window as unknown as { phantom?: { solana?: { on?: (e: string, cb: () => void) => void; off?: (e: string, cb: () => void) => void } } }).phantom?.solana;
    const refresh = () => setTick((n) => n + 1);
    phantom?.on?.("accountChanged", refresh);
    refresh();
    return () => phantom?.off?.("accountChanged", refresh);
  }, []);

  useEffect(() => {
    setLive(liveSeats());
  }, [tick, links]);

  function pick(row: Seat) {
    chooseAccount(row.address);
    if (row.walletId) rememberWallet(row.walletId as WalletId);
    setChosen(row.address);
    onPick?.(row.address);
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4" data-tick={tick}>
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Accounts</p>
      <h2 className="mt-1 text-lg font-semibold">Every wallet that is open stays on the desk.</h2>
      <p className="mt-1 text-sm text-white/55">
        Connect Phantom, Solflare, Backpack, or another wallet. Each one adds its open account. Switching inside that wallet shows the new account here. A wallet does not hand over the accounts it has closed, so those appear only after you open them and connect again. The one you pick is the one that signs. The rest stay linked.
      </p>
      {seats.length === 0 ? <p className="mt-3 text-sm text-white/45">No account yet. Connect a wallet below.</p> : null}
      <ul className="mt-3 flex flex-wrap gap-2">
        {seats.map((row) => (
          <li key={row.key}>
            <button
              type="button"
              onClick={() => pick(row)}
              className={cn("rounded-2xl border px-3 py-2 text-left", current?.address === row.address ? "border-[#d7e36a] bg-white text-black" : "border-white/10")}
            >
              <span className="block text-sm font-semibold">{row.name}</span>
              <span className="block font-mono text-[11px] opacity-70">{row.address.slice(0, 4)}…{row.address.slice(-4)} · {row.live ? "open now" : "linked"}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
