import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useCover } from "@/components/private-cover";
import { readWalletLedger, type LedgerAction, type LedgerRow } from "@/lib/wallet-ledger";
import { cn } from "@/lib/utils";

type Filter = "all" | "funding" | "trade" | "in" | "out";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "funding", label: "Funding" },
  { id: "trade", label: "Trades" },
  { id: "in", label: "In" },
  { id: "out", label: "Out" },
];

function short(value: string): string {
  if (!value) return "—";
  if (value.length < 16) return value;
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function ago(time: number | null): string {
  if (!time) return "";
  const sec = Math.max(0, Math.floor(Date.now() / 1000 - time));
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 48) return min % 60 ? `${hr}h ${min % 60}m ago` : `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return hr % 24 ? `${day}d ${hr % 24}h ago` : `${day}d ago`;
  const mo = Math.floor(day / 30);
  return day % 30 ? `${mo}mo ${day % 30}d ago` : `${mo}mo ago`;
}

function amount(row: LedgerRow): string {
  if (!(row.amount > 0)) return row.asset || "—";
  const digits = row.asset === "USDC" || row.asset === "USDT" ? 2 : row.amount >= 1 ? 4 : 6;
  const n = row.amount.toLocaleString("en-US", { maximumFractionDigits: digits });
  return `${n} ${row.asset}`.trim();
}

function party(row: LedgerRow): string {
  if (row.action === "Trade") return `${row.from} → ${row.to}`;
  if (row.action === "Funding" || row.action === "Sent") return `${short(row.from)} → ${short(row.to)}`;
  if (row.action === "Received") return `${short(row.from)} → ${short(row.to)}`;
  return short(row.signature);
}

function tone(action: LedgerAction): string {
  if (action === "Funding") return "border-[#3d7cff]/50 text-[#9ec1ff]";
  if (action === "Trade") return "border-[#c6a36a]/60 text-[#c6a36a]";
  if (action === "Received") return "border-[#d6ff4a]/50 text-[#d6ff4a]";
  if (action === "Failed") return "border-[#ff5d73]/40 text-[#ff5d73]";
  return "border-white/15 text-[#e7e2d6]/80";
}

function keep(row: LedgerRow, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "funding") return row.action === "Funding";
  if (filter === "trade") return row.action === "Trade";
  if (filter === "in") return row.action === "Received";
  return row.action === "Sent";
}

/** Chain history for the open wallet. Funding, sends, and trades. Not a link out. */
export function WalletLedger({ owner }: { owner: string }) {
  const cover = useCover();
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [next, setNext] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState("");
  const [busy, setBusy] = useState(false);
  const [fault, setFault] = useState("");

  useEffect(() => {
    if (!owner) {
      setRows([]);
      setNext("");
      setFault("");
      return;
    }
    let live = true;
    setBusy(true);
    setFault("");
    readWalletLedger(owner)
      .then((book) => {
        if (!live) return;
        setRows(book.rows);
        setNext(book.next);
      })
      .catch((err) => {
        if (!live) return;
        setRows([]);
        setFault(err instanceof Error ? err.message : "The chain did not answer.");
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [owner]);

  const shown = useMemo(() => rows.filter((row) => keep(row, filter)), [rows, filter]);
  const funded = rows.filter((row) => row.action === "Funding" && row.asset === "SOL").reduce((sum, row) => sum + row.amount, 0);
  const trades = rows.filter((row) => row.action === "Trade").length;

  async function more() {
    if (!owner || !next || busy) return;
    setBusy(true);
    try {
      const book = await readWalletLedger(owner, next);
      setRows((prev) => {
        const seen = new Set(prev.map((row) => row.signature + row.action));
        return [...prev, ...book.rows.filter((row) => !seen.has(row.signature + row.action))];
      });
      setNext(book.next);
    } catch (err) {
      setFault(err instanceof Error ? err.message : "The chain did not answer.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(row: LedgerRow) {
    try {
      await navigator.clipboard.writeText(row.signature);
      toast.success("Signature copied");
    } catch {
      toast.error("Could not copy.");
    }
  }

  return (
    <section className="mt-4 overflow-hidden rounded-[28px] border border-white/10 bg-[#101210]">
      <div className="flex items-end justify-between gap-3 px-4 pt-4">
        <div>
          <p className="text-[11px] tracking-[0.18em] text-[#c6a36a] uppercase">This wallet</p>
          <h2 className="mt-1 text-[22px] tracking-tight">What it signed</h2>
        </div>
        <p className="text-right font-mono text-[11px] text-white/40">
          {owner ? (
            <>
              {cover ? "Hidden" : funded > 0 ? `${funded.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL funded` : "On the chain"}
              <span className="mt-0.5 block">{trades ? `${trades} trades in this read` : owner.slice(0, 4) + "…" + owner.slice(-4)}</span>
            </>
          ) : (
            "Not connected"
          )}
        </p>
      </div>
      <div className="mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={cn("min-h-8 shrink-0 rounded-full px-3 text-[12px] font-semibold", filter === item.id ? "bg-[#e7e2d6] text-[#101210]" : "bg-white/8 text-white/60")}
          >
            {item.label}
          </button>
        ))}
      </div>
      {!owner ? <p className="px-4 py-6 text-sm text-white/45">Connect the wallet. Funding, sends, and trades from that address sit here.</p> : null}
      {owner && busy && rows.length === 0 ? <p className="px-4 py-6 text-sm text-white/45">Reading the chain…</p> : null}
      {fault ? <p className="px-4 py-3 text-sm text-[#ff8b8b]">{fault}</p> : null}
      {owner && !busy && !fault && shown.length === 0 ? <p className="px-4 py-6 text-sm text-white/45">Nothing in this read for that filter.</p> : null}
      <ul className="divide-y divide-white/8">
        {shown.map((row) => {
          const key = `${row.signature}:${row.action}:${row.to}`;
          const on = open === key;
          return (
            <li key={key}>
              <button type="button" onClick={() => setOpen(on ? "" : key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className={cn("w-[4.7rem] shrink-0 rounded-full border px-1 py-1 text-center text-[10px] font-semibold tracking-[0.08em] uppercase", tone(row.action))}>
                  {row.action}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-[#e7e2d6]">{party(row)}</span>
                  <span className="block truncate font-mono text-[10px] text-white/35">
                    {row.slot ? row.slot : short(row.signature)}
                    {row.time ? ` · ${ago(row.time)}` : ""}
                  </span>
                </span>
                <span className={cn("shrink-0 text-right font-mono text-[13px] tabular-nums", row.action === "Received" || row.action === "Trade" ? "text-[#d6ff4a]" : "text-[#e7e2d6]")}>
                  {cover ? "Hidden" : amount(row)}
                </span>
              </button>
              {on ? (
                <div className="px-4 pb-3">
                  <p className="break-all font-mono text-[11px] leading-relaxed text-white/55">{row.signature}</p>
                  <div className="mt-2 flex items-center justify-between gap-3 text-[11px] text-white/40">
                    <span>{row.fee > 0 ? `Fee ${row.fee.toFixed(6)} SOL` : "No fee on this read"}</span>
                    <button type="button" onClick={() => void copy(row)} className="font-semibold text-[#c6a36a]">
                      Copy
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {next ? (
        <button type="button" disabled={busy} onClick={() => void more()} className="m-3 min-h-11 w-[calc(100%-1.5rem)] rounded-full bg-white/8 text-sm font-semibold text-[#e7e2d6] disabled:opacity-40">
          {busy ? "Reading…" : "Older"}
        </button>
      ) : owner && rows.length > 0 ? (
        <p className="px-4 py-3 text-[11px] text-white/30">That is the chain on this address. Not a second copy of it.</p>
      ) : null}
    </section>
  );
}
