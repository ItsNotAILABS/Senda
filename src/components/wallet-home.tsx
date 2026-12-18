import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowUpRight, Bluetooth, Plus, RefreshCw } from "lucide-react";
import { BankBook } from "@/components/bank-book";
import { PasskeyCard } from "@/components/passkey-card";
import { AddMoneyScreen } from "@/components/add-money";
import { MarkFace } from "@/components/holding-cards";
import { TokenMark } from "@/components/token-mark";
import { VaultRow } from "@/components/vault-row";
import { loadHouseBook, markHouse } from "@/lib/house-paper";
import { shortPk } from "@/lib/senda-keys";
import { RentWidget } from "@/components/rent-widget";
import { getHouse, formatChg, formatUsd, type HouseListing } from "@/lib/sol-house";
import { CCY_META, formatMoney, sendaDeposit, type Ccy, type Contact, type Tx, type Wallet } from "@/lib/wallet";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

const PRODUCTS = [
  { to: "/lab", label: "Lab", hint: "12 desks" },
  { to: "/market", label: "Market", hint: "Stream" },
  { to: "/invest", label: "Trade", hint: "Jupiter" },
  { to: "/social", label: "Play", hint: "Fill" },
] as const;

function SendAgain({ txs, contacts }: { txs: Tx[]; contacts: Contact[] }) {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const tx of txs) {
    const name = tx.counterparty?.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
    if (names.length === 6) break;
  }
  if (!names.length) {
    for (const person of contacts) {
      if (seen.has(person.name)) continue;
      seen.add(person.name);
      names.push(person.name);
      if (names.length === 6) break;
    }
  }
  if (!names.length) return null;
  return (
    <section className="px-5 pb-4">
      <div className="flex items-baseline justify-between pb-2">
        <h2 className="text-sm font-medium text-muted">Send again</h2>
        <Link to="/payments" search={{ act: "send", from: undefined }} className="text-sm text-muted">See all</Link>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {names.map((name) => (
          <Link key={name} to="/payments" search={{ act: "send", from: undefined }} className="flex w-16 shrink-0 flex-col items-center gap-1">
            <span className="grid size-12 place-items-center rounded-full bg-[#e7e2d6] text-sm font-semibold text-[#101210]">
              {name.replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "•"}
            </span>
            <span className="w-full truncate text-center text-[11px] text-muted">{name.split(" ")[0]}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function WalletHome() {
  const { w, usd, ready, setTag, add } = useWallet();
  const [addOpen, setAddOpen] = useState(false);
  const [acctOpen, setAcctOpen] = useState(false);
  const [tagDraft, setTagDraft] = useState("");
  const [movers, setMovers] = useState<HouseListing[]>([]);
  const [house, setHouse] = useState<HouseListing[]>([]);

  useEffect(() => {
    getHouse()
      .then((rows) => {
        const pre = rows.filter((r) => r.venue === "prestocks");
        setHouse(pre);
        setMovers(pre.slice(0, 8));
      })
      .catch(() => {
        /* keep */
      });
  }, []);

  const book = typeof window === "undefined" ? {} : loadHouseBook();
  const held = house.filter((h) => (book[h.id]?.shares ?? 0) !== 0);
  const solOwner = w.links.find((row) => (row.kind === "phantom" || row.kind === "solana") && row.address)?.address ?? "";

  return (
    <main className="flex flex-1 flex-col">
      {addOpen ? <AddMoneyScreen onClose={() => setAddOpen(false)} /> : null}
      {acctOpen ? <AddAccountScreen onClose={() => setAcctOpen(false)} /> : null}
      <section className="px-4 pt-4">
        <div className="overflow-hidden rounded-[28px] bg-[#e7e2d6] text-[#101210] shadow-[0_20px_50px_rgba(0,0,0,0.28)]">
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] tracking-[0.16em] uppercase text-black/45">Cash</p>
              {ready && w.tag !== "@you" ? <p className="text-xs font-medium text-black/50">{w.tag}</p> : null}
            </div>
            <p className="mt-2 font-display text-[3.25rem] leading-none tracking-tight tabular-nums" suppressHydrationWarning>
              {ready ? formatMoney(usd, "USD") : "—"}
            </p>
            <p className="mt-2 text-sm text-black/50" suppressHydrationWarning>
              {ready ? `${formatMoney(w.balances.USDC, "USDC")} USDC · ${w.balances.SOL.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL · ${formatMoney(w.balances.MXN, "MXN")}` : "Reading the account"}
            </p>
          </div>
          <div className="grid grid-cols-4 border-t border-black/10">
            <button type="button" onClick={() => setAddOpen(true)} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-semibold">
              <Plus className="size-4" strokeWidth={2.2} />
              Add
            </button>
            <Link to="/payments" search={{ act: "send", from: undefined }} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-semibold">
              <ArrowUpRight className="size-4" strokeWidth={2.2} />
              Send
            </Link>
            <Link to="/payments" search={{ act: "exchange", from: undefined }} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-semibold">
              <RefreshCw className="size-4" strokeWidth={2.2} />
              Exchange
            </Link>
            <Link to="/payments" search={{ act: "nearby", from: undefined }} className="flex min-h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-semibold">
              <Bluetooth className="size-4" strokeWidth={2.2} />
              Nearby
            </Link>
          </div>
        </div>
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          <Link to="/cards" search={{ spend: 0 }} className="shrink-0 rounded-full bg-white px-3 py-2 text-xs font-semibold text-black">Card</Link>
          <Link to="/revolut" className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Revolut</Link>
          <Link to="/payments/payouts" className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Cash pickup</Link>
          <Link to="/payments/mexico" className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Pesos</Link>
          <Link to="/payments/add" className="shrink-0 rounded-full bg-white/10 px-3 py-2 text-xs font-semibold">Bank</Link>
        </div>
      </section>
      {solOwner ? <RentWidget /> : null}
      <section className="px-5 pt-3 pb-3">
        {ready && w.tag === "@you" ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const r = setTag(tagDraft);
              if (!r.ok) toast.error(r.error);
            }}
          >
            <input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              placeholder="Your @tag"
              className="min-h-12 flex-1 rounded-2xl bg-elevated px-4 text-sm outline-none placeholder:text-subtle"
            />
            <button type="submit" className="min-h-12 rounded-full bg-fg px-5 text-sm font-semibold text-bg">
              Set
            </button>
          </form>
        ) : null}
        {usd < 1 ? (
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                const r = add(250, "USD", "cash");
                if (!r.ok) toast.error(r.error);
                else toast.success("$250 paper cash in.");
              }}
              className="min-h-12 w-full rounded-full bg-accent text-base font-semibold text-accent-fg"
            >
              Paper $250
            </button>
            <button type="button" onClick={() => setAddOpen(true)} className="min-h-11 text-sm text-muted">
              Card, bank, or crypto
            </button>
          </div>
        ) : null}
      </section>

      <SendAgain txs={w.txs} contacts={w.contacts} />
      <Ledger w={w} onAdd={() => setAcctOpen(true)} />

      <div className="grid grid-cols-4 gap-2 px-5 pb-6">
        {PRODUCTS.map((p) => (
          <Link
            key={p.to}
            to={p.to}
            className="flex min-h-[4.75rem] flex-col justify-center rounded-2xl bg-paper px-3 text-ink"
          >
            <span className="text-sm font-semibold">{p.label}</span>
            <span className="text-[11px] text-ink/50">{p.hint}</span>
          </Link>
        ))}
      </div>

      <BankBook evm={w.links.find((row) => row.kind === "evm")?.address} />
      <div className="px-5 pb-6">
        <PasskeyCard />
      </div>

      {movers.length > 0 ? (
        <section className="pb-5">
          <div className="flex items-baseline justify-between px-5 pb-2">
            <h2 className="text-sm font-medium text-muted">PreStocks</h2>
            <Link to="/market" className="text-sm text-muted">
              Market
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2 px-3">
            {movers.slice(0, 6).map((r) => (
              <Link
                key={r.id}
                to="/house/$id"
                params={{ id: r.id }}
                className="flex items-center gap-2 rounded-2xl bg-paper p-3 text-ink"
              >
                <TokenMark stock={r} size={36} />
                <div className="min-w-0">
                  <p className="font-display text-base leading-none">{r.symbol}</p>
                  <p className="mt-1 font-mono text-xs tabular-nums">{formatUsd(r.last)}</p>
                  <p className={cn("text-[11px] font-medium", (r.change24h ?? 0) < 0 ? "text-down" : "text-up")}>
                    {formatChg(r.change24h)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {held.length > 0 ? (
        <section className="pb-5">
          <h2 className="px-5 pb-2 text-sm font-medium text-muted">Holdings</h2>
          <ul className="divide-y divide-border">
            {held.map((h) => {
              const pos = book[h.id];
              const mtm = markHouse(pos, h.last);
              return (
                <li key={h.id}>
                  <Link to="/house/$id" params={{ id: h.id }} className="flex items-center justify-between px-5 py-3">
                    <div>
                      <p className="text-sm font-medium">{h.symbol}</p>
                      <p className="font-mono text-xs text-subtle">
                        {pos.shares > 0 ? "Long" : "Short"} {Math.abs(pos.shares).toFixed(4)}
                      </p>
                    </div>
                    <p className="font-mono text-sm">{formatUsd(mtm)}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {w.policies.length > 0 ? (
        <section className="pb-5">
          <div className="flex items-baseline justify-between px-5 pb-2">
            <h2 className="text-sm font-medium text-muted">Cover</h2>
            <Link to="/cover" className="text-sm text-muted">
              All
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {w.policies.slice(0, 3).map((p) => (
              <li key={p.id} className="flex items-baseline justify-between px-5 py-3">
                <p className="text-sm">{p.title}</p>
                <p className="font-mono text-xs text-subtle">{formatMoney(p.cover)}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {w.cards.length > 0 ? (
        <section className="pb-5">
          <div className="flex items-baseline justify-between px-5 pb-2">
            <h2 className="text-sm font-medium text-muted">Cards</h2>
            <Link to="/cards" className="text-sm text-muted">
              All
            </Link>
          </div>
          <ul className="divide-y divide-border">
            {w.cards.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-5 py-3">
                <p className="text-sm">{c.label}</p>
                <p className="font-mono text-xs text-subtle">··{c.last4}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function when(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function Ledger({ w, onAdd }: { w: Wallet; onAdd: () => void }) {
  const fiat = (w.opened ?? ["USD"]).filter((c) => CCY_META[c]?.kind === "fiat");
  const crypto = (w.opened ?? []).filter((c) => CCY_META[c]?.kind === "crypto");
  return (
    <>
      <section className="pb-2">
        <div className="flex items-baseline justify-between px-5 pb-2">
          <h2 className="text-sm font-medium text-muted">Money</h2>
          <button type="button" onClick={onAdd} className="text-sm text-muted">Add</button>
        </div>
        <div className="divide-y divide-border">
          {fiat.map((c) => (
            <AccountRow key={c} ccy={c} bal={w.balances[c] ?? 0} />
          ))}
        </div>
        {crypto.length ? (
          <div className="divide-y divide-border">
            {crypto.map((c) => (
              <AccountRow key={c} ccy={c} bal={w.balances[c] ?? 0} />
            ))}
          </div>
        ) : null}
        {w.links.slice(0, 3).map((l) => (
          <div key={l.id} className="flex items-center gap-3 px-5 py-3.5">
            <MarkFace symbol={l.kind === "evm" ? "ETH" : "SOL"} size={40} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{l.label}</p>
              <p className="truncate font-mono text-xs text-subtle">{shortPk(l.address)}</p>
            </div>
          </div>
        ))}
        {w.methods
          .filter((m) => m.kind === "bank" || m.kind === "card")
          .slice(0, 2)
          .map((m) => (
            <div key={m.id} className="flex items-center gap-3 px-5 py-3.5">
              <div className="grid size-10 place-items-center rounded-full bg-elevated text-xs font-semibold">{m.kind === "bank" ? "ACH" : "••"}</div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{m.label}</p>
                <p className="text-xs text-subtle">{m.kind === "bank" ? "Linked bank" : "Debit"}</p>
              </div>
            </div>
          ))}
        {w.vaults.slice(0, 2).map((v) => (
          <VaultRow key={v.id} vault={v} />
        ))}
      </section>
      <section className="pb-6">
        <div className="flex items-baseline justify-between px-5 pb-2">
          <h2 className="text-sm font-medium text-muted">Activity</h2>
          <Link to="/payments" search={{ act: "send", from: undefined }} className="text-sm text-muted">Pay</Link>
        </div>
        {w.txs.length === 0 ? (
          <p className="px-5 py-4 text-sm text-subtle">No movements yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {w.txs.slice(0, 6).map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.counterparty || t.kind}</p>
                  <p className="text-xs text-subtle">
                    {t.kind}
                    {t.status === "pending" ? " · pending" : ""}
                    {t.createdAt ? ` · ${when(t.createdAt)}` : ""}
                  </p>
                </div>
                <p className={cn("text-sm font-semibold tabular-nums", t.kind === "receive" || t.kind === "add" ? "text-up" : "text-fg")}>
                  {t.kind === "receive" || t.kind === "add" ? "+" : "−"}
                  {formatMoney(t.amount, t.ccy)}
                </p>
              </li>
            ))}
          </ul>
        )}
        <p className="px-5 pt-3 text-xs text-subtle">ACH in · {sendaDeposit(w.tag).routing} · {sendaDeposit(w.tag).account}</p>
      </section>
    </>
  );
}

function AccountRow({ ccy, bal }: { ccy: Ccy; bal: number }) {
  const { usdPer } = useWallet();
  return (
    <Link
      to="/payments"
      search={{ act: "exchange", from: ccy }}
      className="flex items-center gap-3 px-5 py-3.5 active:bg-elevated"
    >
      <MarkFace symbol={ccy} size={40} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{CCY_META[ccy].name}</p>
        <p className="text-xs text-subtle tabular-nums">{formatMoney(bal * (usdPer[ccy] || 0), "USD")}</p>
      </div>
      <p className="text-sm font-semibold tabular-nums">{formatMoney(bal, ccy)}</p>
    </Link>
  );
}
