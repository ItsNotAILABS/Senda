import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ensureProductionWallets, type ProductionWallet } from "@/lib/coffer";
import { cofferSetting, solBalance } from "@/lib/coffer-setting";

const NAME: Record<ProductionWallet["role"], string> = {
  trading: "Trading",
  transfers: "Transfers",
  bank: "Bank",
  neobank: "Neobank",
};

function short(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** The same four addresses every time. A switch does not mint a new wallet, so the money stays where it was. */
export function ProductionWallets() {
  const network = cofferSetting().network;
  const [rows, setRows] = useState<ProductionWallet[]>([]);
  const [sol, setSol] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    setBusy(true);
    setErr("");
    ensureProductionWallets({ data: { network } })
      .then(async (made) => {
        if (!live) return;
        setRows(made);
        window.dispatchEvent(new Event("senda-coffer"));
        const balances = await Promise.all(
          made.map(async (row) => [row.address, await solBalance(row.address, network).catch(() => 0)] as const),
        );
        if (live) setSol(Object.fromEntries(balances));
      })
      .catch((error: unknown) => {
        if (!live) return;
        const message = error instanceof Error ? error.message : "The production wallets did not open.";
        setErr(message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [network]);

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Production wallets</p>
      <h2 className="mt-1 text-lg font-semibold">Trading, transfers, bank, neobank.</h2>
      <p className="mt-1 max-w-xl text-sm text-white/55">
        These open on {network === "mainnet-beta" ? "mainnet" : "devnet"}. Opening them again returns the same address. Switching Phantom, or opening another desk, does not move the money and does not replace the wallet. The key stays at Coffer.
      </p>
      {err ? <p className="mt-3 text-sm text-red-300">{err}</p> : null}
      {busy && rows.length === 0 ? <p className="mt-3 text-sm text-white/45">Opening the same wallets…</p> : null}
      <ul className="mt-3 grid gap-2 lg:grid-cols-2">
        {rows.map((row) => (
          <li key={row.role} className="rounded-2xl border border-white/10 bg-black/30 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-medium">{NAME[row.role]}</p>
              <p className="font-mono text-xs text-white/60">{sol[row.address] != null ? `${sol[row.address].toFixed(4)} SOL` : "…"}</p>
            </div>
            <p className="mt-1 font-mono text-xs text-white/70">{short(row.address)}</p>
            <p className="mt-1 text-xs text-white/40">{row.purpose}</p>
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(row.address).then(() => toast.success(`${NAME[row.role]} address copied.`))}
              className="mt-2 text-xs font-semibold text-accent"
            >
              Copy address
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
