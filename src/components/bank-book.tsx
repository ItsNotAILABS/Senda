import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { frozenWhy } from "@/lib/desk-freeze";
import { hlCash, hlPositions, type HlCash, type HlPosition } from "@/lib/hl-book";
import { hlAccount, hlFund, hlToSpot } from "@/lib/hl-sign";
import { USDC_RAILS } from "@/lib/lifi";

function money(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** The live accounts. Paper cash stays above this. Nothing here is invented. */
export function BankBook({ evm }: { evm?: string }) {
  const [who, setWho] = useState(evm && /^0x[a-fA-F0-9]{40}$/.test(evm) ? evm : "");
  const [cash, setCash] = useState<HlCash | null>(null);
  const [positions, setPositions] = useState<HlPosition[]>([]);
  const [usd, setUsd] = useState("25");
  const [busy, setBusy] = useState("");

  async function read(address = who) {
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      toast.error("Hyperliquid needs the Ethereum address in Phantom.");
      return;
    }
    setBusy("read");
    try {
      const [purse, book] = await Promise.all([
        hlCash({ data: { user: address } }),
        hlPositions({ data: { user: address } }),
      ]);
      setCash(purse);
      setPositions(book);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hyperliquid did not answer.");
    } finally {
      setBusy("");
    }
  }

  async function open() {
    setBusy("open");
    try {
      const address = await hlAccount();
      setWho(address);
      await read(address);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Phantom did not open the Ethereum account.");
    } finally {
      setBusy("");
    }
  }

  async function move(toPerp: boolean) {
    const held = frozenWhy();
    if (held) return toast.error(held);
    const amount = Number(usd);
    if (!(amount > 0)) return toast.error("Enter an amount.");
    setBusy(toPerp ? "perp" : "spot");
    try {
      if (toPerp) await hlFund(amount);
      else await hlToSpot(amount);
      toast.success(toPerp ? "Spot USDC is in the perp account." : "Perp USDC is back in spot.");
      if (who) await read(who);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hyperliquid did not move it.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="px-5 pb-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-muted">Accounts</h2>
        <button type="button" onClick={() => void (who ? read() : open())} className="text-sm text-muted">
          {busy === "read" || busy === "open" ? "Reading" : "Refresh"}
        </button>
      </div>
      <div className="mt-2 overflow-hidden rounded-[22px] border border-white/10 bg-[#10131c]">
        {!who ? (
          <button type="button" onClick={() => void open()} className="min-h-14 w-full px-4 text-left text-sm">
            Read the Ethereum account. Hyperliquid clears it. Senda does not hold it.
          </button>
        ) : (
          <div className="px-4 py-3">
            <p className="font-mono text-[11px] text-white/40">{who.slice(0, 6)}…{who.slice(-4)} · {cash?.abstraction || "Hyperliquid"}</p>
            <p className="mt-2 font-mono text-3xl tabular-nums">{cash ? money(cash.account) : "—"}</p>
            <p className="text-xs text-white/45">Perp account value. Not the paper balance above.</p>
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-white/45">Withdrawable</dt><dd className="font-mono">{cash ? money(cash.perp) : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-white/45">Margin in use</dt><dd className="font-mono">{cash ? money(cash.margin) : "—"}</dd></div>
              <div className="flex justify-between"><dt className="text-white/45">Spot USDC free</dt><dd className="font-mono">{cash ? money(cash.spot) : "—"}</dd></div>
            </dl>
            {cash && cash.coins.filter((row) => row.coin !== "USDC").length ? (
              <ul className="mt-3 flex flex-wrap gap-1">
                {cash.coins.filter((row) => row.coin !== "USDC").slice(0, 8).map((row) => (
                  <li key={row.coin} className="rounded-full bg-white/10 px-2 py-1 font-mono text-[11px]">{row.coin} {row.free.toLocaleString("en-US", { maximumFractionDigits: 4 })}</li>
                ))}
              </ul>
            ) : null}
            {positions.length ? (
              <ul className="mt-3 divide-y divide-white/10 text-sm">
                {positions.slice(0, 6).map((row) => (
                  <li key={`${row.dex}:${row.coin}`} className="flex justify-between py-1.5">
                    <span>{row.side === "long" ? "Long" : "Short"} {row.coin}</span>
                    <span className="font-mono">{money(row.pnl)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-3 flex gap-2">
              <input value={usd} onChange={(event) => setUsd(event.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" aria-label="USDC to move" className="h-11 w-24 rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
              <button type="button" disabled={busy !== ""} onClick={() => void move(true)} className="h-11 flex-1 rounded-full bg-[#d6ff4a] text-xs font-semibold text-[#10140a] disabled:opacity-40">{busy === "perp" ? "Signing" : "To perps"}</button>
              <button type="button" disabled={busy !== ""} onClick={() => void move(false)} className="h-11 flex-1 rounded-full bg-white text-xs font-semibold text-black disabled:opacity-40">{busy === "spot" ? "Signing" : "To spot"}</button>
            </div>
          </div>
        )}
      </div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        <Link to="/payments" search={{ act: "send", from: undefined }} className="shrink-0 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black">Send</Link>
        <Link to="/payments/payouts" className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Cash</Link>
        <Link to="/cards" search={{ spend: 0 }} className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Card</Link>
        <Link to="/invest" search={{ desk: "hl" }} className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Hyperliquid</Link>
        {USDC_RAILS.map((row) => (
          <Link key={row.id} to="/payments" search={{ act: "exchange", from: undefined }} className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">{row.label}</Link>
        ))}
      </div>
    </section>
  );
}
