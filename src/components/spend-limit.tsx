import { useEffect, useState } from "react";
import { ensureSpendNest, SPEND_CAP_RAW, type SpendNest } from "@/lib/coffer";
import { cofferSetting } from "@/lib/coffer-setting";

const NAME: Record<string, string> = {
  trading: "Trading",
  transfers: "Transfers",
  bank: "Bank",
  neobank: "Neobank",
};

/** The cap Coffer enforces. A build over it is refused before a key is opened. */
export function SpendLimit() {
  const network = cofferSetting().network;
  const [nest, setNest] = useState<SpendNest | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    ensureSpendNest({ data: { network } })
      .then((row) => {
        if (live) setNest(row);
      })
      .catch((error: unknown) => {
        if (live) setErr(error instanceof Error ? error.message : "The limit did not open.");
      });
    return () => {
      live = false;
    };
  }, [network]);

  const sol = Number(SPEND_CAP_RAW) / 1_000_000_000;
  const usdc = Number(SPEND_CAP_RAW) / 1_000_000;

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Coffer limit</p>
      <h2 className="mt-1 text-lg font-semibold">{sol} SOL, or {usdc} USDC, per build.</h2>
      <p className="mt-1 max-w-xl text-sm text-white/55">
        Trading, transfers, bank, and neobank sit under one nested wallet. Coffer judges the cap when a transfer is built. Over the cap, the key stays sealed and nothing is sent. Switching wallets does not raise it.
      </p>
      {err ? <p className="mt-3 text-sm text-red-300">{err}</p> : null}
      {nest ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {nest.children.map((row) => (
            <li key={row.id} className="rounded-xl bg-black/30 px-3 py-2">
              <p className="text-sm font-medium">{NAME[row.role] || row.label}</p>
              <p className="font-mono text-[11px] text-white/50">{row.address.slice(0, 4)}…{row.address.slice(-4)}</p>
            </li>
          ))}
          {nest.children.length === 0 ? <li className="text-sm text-white/45">The production wallets are not open yet. They open on Wallets, then this limit holds them.</li> : null}
        </ul>
      ) : err ? null : <p className="mt-3 text-sm text-white/45">Setting the limit…</p>}
    </section>
  );
}
