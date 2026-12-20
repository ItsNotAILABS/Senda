import { useEffect, useState } from "react";
import { ICP_LEDGERS } from "@/lib/icp-money";
import { readIcpLedgers } from "@/lib/icp-money-fns";

type Row = { symbol: string; ledger: string; live: boolean };

/** The ICP money plane. Live means the canister is still a ledger. The transfer stays closed. */
export function IcpMoneyDesk() {
  const [rows, setRows] = useState<Row[]>([]);
  const [why, setWhy] = useState("Reading the ledgers.");

  useEffect(() => {
    let on = true;
    readIcpLedgers()
      .then((book) => {
        if (!on) return;
        setRows(book.rows);
        setWhy(book.transfer.why);
      })
      .catch(() => on && setWhy("The ledger directory did not answer. Nothing was sent."));
    return () => {
      on = false;
    };
  }, []);

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
      <h2 className="text-lg">ICP ledgers</h2>
      <p className="mt-2 text-sm text-muted">
        Parallax kept the books. These canisters are the money. ckUSDC is USDC locked on Ethereum and minted on the Internet Computer. ckSOL is SOL held there, which is the opposite of a send on Solana. This desk can see that a canister is still a ledger. It cannot move the balance.
      </p>
      <ul className="mt-4 divide-y divide-white/10">
        {ICP_LEDGERS.map((row) => {
          const live = rows.find((item) => item.symbol === row.symbol);
          return (
            <li key={row.symbol} className="py-3">
              <p className="font-semibold">{row.symbol} {live ? (live.live ? "· ledger" : "· not confirmed") : "· …"}</p>
              <p className="mt-1 font-mono text-[11px] text-white/40">{row.ledger}</p>
              <p className="mt-1 text-sm text-white/55">{row.line}</p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-white/70">{why}</p>
    </section>
  );
}
