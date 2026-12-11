/** Reads whether a published ledger canister is still a ledger. It does not transfer. */

import { createServerFn } from "@tanstack/react-start";
import { ICP_LEDGERS, icpTransfer } from "@/lib/icp-money";

export const readIcpLedgers = createServerFn({ method: "GET" }).handler(async () => {
  const rows = await Promise.all(
    ICP_LEDGERS.map(async (row) => {
      try {
        const res = await fetch(`https://ic-api.internetcomputer.org/api/v3/canisters/${row.ledger}`, { signal: AbortSignal.timeout(8000) });
        const body = (await res.json()) as { canister_type?: string };
        return { symbol: row.symbol, ledger: row.ledger, live: res.ok && body.canister_type === "ledger" };
      } catch {
        return { symbol: row.symbol, ledger: row.ledger, live: false };
      }
    }),
  );
  return { rows, transfer: icpTransfer() };
});
