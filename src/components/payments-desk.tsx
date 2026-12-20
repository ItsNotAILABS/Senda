import { useEffect, useMemo, useState } from "react";
import { addressRisk } from "@/lib/address-risk";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { cardLink } from "@/lib/card-link";
import { ArrowDownLeft, ArrowUpRight, Bluetooth, Link2, Plus, RefreshCw } from "lucide-react";
import { AddMoneyScreen } from "@/components/add-money";
import { FundRails } from "@/components/fund-rails";
import { SendaWallet } from "@/components/senda-wallet";
import { OutRails } from "@/components/out-rails";
import { MoneyJumps } from "@/components/money-jumps";
import { BitsoDesk } from "@/components/bitso-desk";
import { LatamNote } from "@/components/latam-note";
import { MexicoSend } from "@/components/mexico-send";
import { MxnbCard } from "@/components/mxnb-card";
import { MoveWidget } from "@/components/move-widget";
import { ClearStrip } from "@/components/clear-strip";
import { MoneyBar } from "@/components/money-bar";
import { MoneyLife } from "@/components/money-life";
import { TransferAgent } from "@/components/transfer-agent";
import { PayServices } from "@/components/pay-services";
import { BearMake } from "@/components/bear-make";
import { SendFlight } from "@/components/send-flight";
import { PersonSend } from "@/components/person-send";
import { PrivateRail } from "@/components/private-rail";
import { SpaceDesk } from "@/components/space-desk";
import { NearbyDesk } from "@/components/nearby-desk";
import { TabLead } from "@/components/tab-lead";
import { rememberClear } from "@/lib/clearing";
import { noteFill } from "@/lib/account-book";
import { connectPhantom, readChain, splHolding } from "@/lib/phantom";
import { noteSpan } from "@/lib/profile-fns";
import { lastBuildMs, paySol, payToken, payUsdc, warmSend } from "@/lib/solana-pay";
import { laneOf } from "@/lib/slot";
import { CCYS, CCY_META, formatMoney, revolutFee, type Ccy, type Contact, type Tx } from "@/lib/wallet";
import { rate } from "@/lib/wallet-fx";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { cn } from "@/lib/utils";

export type PayAct = "send" | "request" | "exchange" | "add" | "withdraw" | "nearby" | "chain";

const ACTS: { id: PayAct; label: string; icon: typeof ArrowUpRight }[] = [
  { id: "send", label: "Send", icon: ArrowUpRight },
  { id: "chain", label: "On chain", icon: Link2 },
  { id: "request", label: "Request", icon: ArrowDownLeft },
  { id: "nearby", label: "Nearby", icon: Bluetooth },
  { id: "exchange", label: "Exchange", icon: RefreshCw },
  { id: "add", label: "Add", icon: Plus },
];

const field =
  "min-h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none placeholder:text-subtle";

const SEND_PRESETS = [1, 5, 10, 25, 50] as const;

const DOORS: { to: "/private" | "/tickets" | "/payments/house" | "/payments/rails" | "/payments/shop" | "/wallet" | "/payments/mexico" | "/feedback"; label: string }[] = [
  { to: "/private", label: "Private" },
  { to: "/tickets", label: "Tickets" },
  { to: "/payments/house", label: "House" },
  { to: "/payments/rails", label: "Cash" },
  { to: "/payments/shop", label: "Shop" },
  { to: "/payments/mexico", label: "Mexico" },
  { to: "/wallet", label: "Swap" },
  { to: "/feedback", label: "Feedback" },
];

const PERSON_TX = new Set<Tx["kind"]>(["send", "receive", "request", "nearby", "split"]);

/** Latest person per counterparty. Only rows that already exist on the wallet. */
function payAgainRows(txs: Tx[], contacts: Contact[]) {
  const seen = new Set<string>();
  const rows: { id: string; label: string; tag: string; name: string; amount: number; ccy: Ccy; note: string }[] = [];
  for (const t of txs) {
    if (!PERSON_TX.has(t.kind)) continue;
    const who = t.counterparty.trim();
    if (!who) continue;
    if (t.kind === "nearby" && !who.startsWith("@")) continue;
    const key = who.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const contact = contacts.find((c) => {
      const raw = who.toLowerCase();
      const handle = c.tag.trim().toLowerCase();
      return c.name.trim().toLowerCase() === raw || handle === raw || handle === `@${raw.replace(/^@/, "")}`;
    });
    const tag = contact?.tag || who;
    const name = contact?.name || (who.startsWith("@") ? "" : who);
    const note = t.note.trim();
    const userNote = /^pain\.001|^nearby |^iso /i.test(note) ? "" : note;
    rows.push({ id: t.id, label: who, tag, name, amount: t.amount, ccy: t.ccy, note: userNote });
  }
  return rows;
}

export type SendPage = PayAct | "activity" | "pockets" | "space" | "mexico" | "shop";

export function PaymentsDesk({ initialAct, initialFrom, page }: { initialAct?: string; initialFrom?: string; page?: SendPage }) {
  const lone = Boolean(page);
  const start: PayAct =
    page === "chain" || page === "request" || page === "nearby" || page === "exchange" || page === "add" || page === "send" || page === "withdraw"
      ? page
      : ACTS.some((a) => a.id === initialAct)
        ? (initialAct as PayAct)
        : "send";
  const [act, setAct] = useState<PayAct>(start);
  const [sendLane, setSendLane] = useState<"wallet" | "bearer">("wallet");
  const [also, setAlso] = useState<"fund" | "rails" | "">("");
  const [pocket, setPocket] = useState<Ccy | null>(null);
  const w = useWallet();
  const fromInit = CCYS.includes(initialFrom as Ccy) ? (initialFrom as Ccy) : "USD";

  const total = CCYS.reduce((s, c) => s + (w.w.balances[c] || 0) * (w.usdPer[c] || (c === "USD" || c === "USDC" ? 1 : 0)), 0);
  const open = CCYS.filter((c) => w.w.opened.includes(c) || (w.w.balances[c] || 0) > 0);
  const pockets = (open.length ? open : (["USD"] as Ccy[])).map((c) => ({
    c,
    v: w.w.balances[c] || 0,
  }));

  return (
    <div className="space-y-3 px-3 pt-[max(3.25rem,env(safe-area-inset-top))] pb-3 lg:px-4 lg:pt-4">
      {lone ? null : (
      <TabLead
        kicker="Send"
        title="To a wallet"
        accent="or a QR."
        line="A wallet address and a bearer are different. Pick one."
        live={["Send", "On-chain USDC", "Request", "Nearby", "Exchange", "Add"]}
        coming={["Bank wires", "A handle that exists outside this browser"]}
      />
      )}
      {lone ? null : <MoneyBar />}

      {!lone || page === "space" ? <SpaceDesk /> : null}

      {page === "mexico" ? (
        <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Mexico</p>
          <h2 className="mt-1 text-xl font-semibold">USDC, quoted in pesos.</h2>
          <p className="mt-1 text-sm text-muted">You sign a Solana send. It is not a CLABE, a SPEI, or cash at a store. MXNB is a different mint, and it is empty.</p>
          <div className="mt-4 space-y-4">
            <MexicoSend owner={w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? ""} />
            <LatamNote />
            <PrivateRail rail="Mexico" />
            <MxnbCard />
          </div>
        </section>
      ) : null}

      {page === "shop" ? (
        <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Shop</p>
          <h2 className="mt-1 text-xl font-semibold">USDC at the counter.</h2>
          <p className="mt-1 text-sm text-muted">Make a bill, or pay one. A clock can kill the bill. A tip rides in the same signature. It is not a card, and it is not a second balance.</p>
          <div className="mt-4">
            <MoneyLife start="qr" only />
          </div>
          <div className="mt-4">
            <PrivateRail rail="Shop" />
          </div>
        </section>
      ) : null}

      {page !== "mexico" && page !== "shop" && (!lone || (page !== "space" && page !== "pockets" && page !== "activity")) ? (
      <section className={cn("send-glass rounded-[28px]", act === "nearby" ? "py-4" : "p-5")}>
        <div className={cn("flex gap-2 overflow-x-auto pb-1", act === "nearby" ? "px-4" : "", lone && "hidden")}>
          {ACTS.map((a) => {
            const on = act === a.id;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setAct(a.id)}
                className={cn(
                  "h-10 shrink-0 rounded-full px-4 text-sm font-semibold",
                  on ? "bg-accent text-accent-fg" : "border border-white/10 text-muted",
                )}
              >
                {a.label}
              </button>
            );
          })}
          {DOORS.map((door) => (
            <Link key={door.to} to={door.to} className="flex h-10 shrink-0 items-center rounded-full border border-white/10 px-4 text-sm font-semibold text-white/70">
              {door.label}
            </Link>
          ))}
        </div>
        {act === "send" ? (
          <div className="mt-4 space-y-6">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setSendLane("wallet")} className={cn("h-12 rounded-full text-sm font-semibold", sendLane === "wallet" ? "bg-white text-black" : "border border-white/15 text-white/70")}>
                To a wallet
              </button>
              <button type="button" onClick={() => setSendLane("bearer")} className={cn("h-12 rounded-full text-sm font-semibold", sendLane === "bearer" ? "bg-[#d7e36a] text-black" : "border border-white/15 text-white/70")}>
                Bearer
              </button>
            </div>
            {sendLane === "wallet" ? (
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Wallet</p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight">Send to a wallet.</h2>
              <p className="mt-1 text-sm text-white/55">Their Solana address. USDC leaves unless you pick another token you already hold. That token is what they receive. This does not make a bearer.</p>
              <ChainPay w={w} cashOut={false} />
            </div>
            ) : (
            <div>
              <h2 className="text-2xl font-semibold tracking-tight">Bearer</h2>
              <div className="mt-3">
                <BearMake />
              </div>
            </div>
            )}
            {sendLane === "wallet" ? (
            <>
            <div className="border-t border-white/10 pt-4">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">No Solana wallet</p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">Venmo, Cash App, and the rest.</h2>
              <p className="mt-1 text-sm text-white/55">They pay in the app they already use. You fund Base USDC. Senda does not see that payment.</p>
              <div className="mt-3">
                <PersonSend />
                <div className="mt-3">
                  <PayServices rail="Send" />
                </div>
              </div>
            </div>
            <TransferAgent
              surface="send"
              owner={w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? ""}
              pocket={w.w.balances.USDC || 0}
            />
            <div className="flex gap-2">
              {([
                ["fund", "Fund a wallet"],
                ["rails", "Other rails"],
              ] as const).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setAlso((cur) => (cur === id ? "" : id))} className={cn("h-10 rounded-full px-4 text-sm font-semibold", also === id ? "bg-white text-black" : "border border-white/15")}>
                  {label}
                </button>
              ))}
            </div>
            {also === "fund" ? (
              <>
                <FundRails />
                <SendaWallet />
              </>
            ) : null}
            {also === "rails" ? (
              <>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Link to="/wallet" className="rounded-2xl border border-white/10 px-4 py-3">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#d7e36a]">Swap</p>
                    <p className="mt-1 text-sm font-semibold">Trade a token</p>
                  </Link>
                  <Link to="/payments/network" className="rounded-2xl border border-white/10 px-4 py-3">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#d7e36a]">Move</p>
                    <p className="mt-1 text-sm font-semibold">Pick the rail</p>
                  </Link>
                  <Link to="/private" className="rounded-2xl border border-white/10 px-4 py-3">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-[#d7e36a]">Private</p>
                    <p className="mt-1 text-sm font-semibold">The full bearer desk</p>
                  </Link>
                </div>
                <Link to="/payments/house" className="block rounded-[22px] border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[11px] tracking-[0.16em] text-accent uppercase">House rails</p>
                  <p className="mt-1 text-sm font-semibold">Mexico, Guatemala, El Salvador, and the US</p>
                </Link>
                <Link to="/payments/rails" className="block rounded-[22px] border border-white/10 bg-black/20 px-4 py-3">
                  <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Cash rails</p>
                  <p className="mt-1 text-sm font-semibold">Western Union and MoneyGram</p>
                </Link>
                <MoneyLife />
                <MoveWidget owner={w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? ""} />
                <BitsoDesk owner={w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? ""} />
                <SendForm w={w} />
              </>
            ) : null}
            </>
            ) : null}
          </div>
        ) : null}
        {act === "chain" ? <ChainPay w={w} /> : null}
        {act === "nearby" ? <div className="space-y-4"><NearbyDesk /><div className="px-4"><PrivateRail rail="Nearby" /></div></div> : null}
        {act === "request" ? <div className="space-y-4"><RequestForm w={w} /><PrivateRail rail="Request" /></div> : null}
        {act === "exchange" ? <ExchangeForm key={pocket ?? fromInit} w={w} fromInit={pocket ?? fromInit} /> : null}
        {act === "add" ? <AddForm w={w} /> : null}
      </section>
      ) : null}

      {!lone || page === "pockets" || page === "activity" ? (
      <section className={cn("grid gap-3", page === "activity" ? "" : page === "pockets" ? "" : "xl:grid-cols-[minmax(0,1fr)_300px]")}>
        <section className={cn("send-glass overflow-hidden rounded-[28px]", page === "activity" && "hidden")}>
          <div className="flex items-baseline justify-between px-4 pt-4 pb-2">
            <h2 className="text-sm font-semibold">Pockets</h2>
            <p className="font-mono text-[11px] text-subtle">
              {formatMoney(total, "USD")} · {w.w.tag}
            </p>
          </div>
          <ul>
            {pockets.map((p) => {
              const meta = CCY_META[p.c];
              const px = w.usdPer[p.c] || (p.c === "USD" || p.c === "USDC" ? 1 : 0);
              return (
                <li key={p.c} className="border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setPocket(p.c);
                      setAct("exchange");
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-full glass font-mono text-[11px]">
                      {meta.flag}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{meta.name}</span>
                      <span className="block font-mono text-[11px] text-subtle">{p.c}</span>
                    </span>
                    <span className="text-right">
                      <span className="block font-mono text-sm tabular-nums">{formatMoney(p.v, p.c)}</span>
                      {p.c !== "USD" && px > 0 ? (
                        <span className="block font-mono text-[11px] text-subtle tabular-nums">{formatMoney(p.v * px, "USD")}</span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <aside className={cn("send-glass h-fit rounded-[28px] p-4", page === "pockets" && "hidden")}>
          <h2 className="text-sm font-semibold">Activity</h2>
          {w.w.txs.length === 0 ? <p className="py-4 text-sm text-subtle">Nothing sent yet.</p> : null}
          <ul>
            {w.w.txs.slice(0, 8).map((t) => (
              <li key={t.id} className="border-t border-white/10 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm font-medium">{t.counterparty}</p>
                  <p className="font-mono text-xs tabular-nums">{formatMoney(t.amount, t.ccy)}</p>
                </div>
                <p className="text-xs text-subtle">
                  {t.kind}
                  {t.note ? ` · ${t.note}` : ""}
                </p>
              </li>
            ))}
          </ul>
        </aside>
      </section>
      ) : null}
      {lone ? null : <ClearStrip desk="send" />}
    </div>
  );
}

const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_MINT = "So11111111111111111111111111111111111111112";

type Held = { symbol: string; mint: string; decimals: number; ui: number };

function ChainPay({ w, cashOut = true }: { w: ReturnType<typeof useWallet>; cashOut?: boolean }) {
  const owner = w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  const [held, setHeld] = useState<Held[]>([
    { symbol: "USDC", mint: USDC_MINT, decimals: 6, ui: 0 },
    { symbol: "SOL", mint: SOL_MINT, decimals: 9, ui: 0 },
  ]);
  const [mint, setMint] = useState(USDC_MINT);
  const [to, setTo] = useState("");
  const [usd, setUsd] = useState(1);
  const [amountText, setAmountText] = useState("1");
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [sig, setSig] = useState("");
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Held[]>([]);
  const [flight, setFlight] = useState<"idle" | "fly" | "land" | "back">("idle");
  const [pace, setPace] = useState("");
  const asset = held.find((row) => row.mint === mint) ?? held[0];
  const cash = asset.symbol === "USDC";
  const link = useMemo(() => {
    const dest = to.trim();
    if (!dest || !cash) return "";
    const params = new URLSearchParams({
      amount: String(usd),
      "spl-token": USDC_MINT,
    });
    if (memo.trim()) params.set("memo", memo.trim());
    return `solana:${dest}?${params.toString()}`;
  }, [to, usd, memo, cash]);
  const shown = !Number.isFinite(usd) || usd <= 0 ? (cash ? "$0" : "0") : cash ? (Number.isInteger(usd) ? `$${usd}` : `$${usd.toFixed(2)}`) : `${usd} ${asset.symbol}`;
  const dest = to.trim();
  const risk = dest.length >= 32 ? addressRisk(dest) : null;
  const short = !dest ? "—" : dest.length <= 12 ? dest : `${dest.slice(0, 4)}…${dest.slice(-4)}`;

  useEffect(() => {
    if (!owner) return;
    let live = true;
    void readChain(owner)
      .then((row) => {
        if (!live) return;
        const base: Held[] = [
          { symbol: "USDC", mint: USDC_MINT, decimals: 6, ui: row.tokens.find((token) => token.mint === USDC_MINT)?.ui ?? 0 },
          { symbol: "SOL", mint: SOL_MINT, decimals: 9, ui: row.sol },
        ];
        for (const token of row.tokens) {
          if (token.mint === USDC_MINT) continue;
          base.push({ symbol: token.symbol, mint: token.mint, decimals: token.decimals, ui: token.ui });
        }
        setHeld((cur) => {
          const next = [...base];
          for (const item of cur) {
            if (!next.some((row) => row.mint === item.mint)) next.push(item);
          }
          return next;
        });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [owner]);

  useEffect(() => {
    if (dest.length >= 32) warmSend();
  }, [dest]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    let live = true;
    const id = window.setTimeout(() => {
      void fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(q)}`, { headers: { accept: "application/json" } })
        .then((res) => (res.ok ? res.json() : []))
        .then((rows: Array<{ id?: string; symbol?: string; decimals?: number }>) => {
          if (!live || !Array.isArray(rows)) return;
          setHits(
            rows
              .filter((row) => row.id && row.symbol)
              .slice(0, 6)
              .map((row) => ({ symbol: row.symbol || "", mint: row.id || "", decimals: row.decimals ?? 6, ui: held.find((item) => item.mint === row.id)?.ui ?? 0 })),
          );
        })
        .catch(() => undefined);
    }, 180);
    return () => {
      live = false;
      window.clearTimeout(id);
    };
  }, [query, held]);

  function choose(row: Held) {
    setHeld((cur) => (cur.some((item) => item.mint === row.mint) ? cur : [...cur, row]));
    setMint(row.mint);
    setQuery("");
    setHits([]);
    setFlight("idle");
  }

  function pickUsd(n: number) {
    setUsd(n);
    setAmountText(String(n));
  }

  function onAmount(raw: string) {
    const cleaned = raw.replace(/[^0-9.]/g, "");
    const [head, ...rest] = cleaned.split(".");
    const next = rest.length ? `${head}.${rest.join("").slice(0, cash ? 2 : 6)}` : head;
    setAmountText(next);
    const n = Number(next);
    setUsd(next === "" || next === "." || Number.isNaN(n) ? 0 : n);
  }

  async function send() {
    if (owner && asset.ui <= 0) {
      toast.error(`${asset.symbol} is not in this wallet.`);
      return;
    }
    const started = performance.now();
    setBusy(true);
    setFlight("fly");
    setPace("");
    try {
      const who = owner || (await connectPhantom());
      if (!owner) {
        const linked = w.linkChain(who, "Phantom", "phantom");
        if (!linked.ok) throw new Error(linked.error || "The wallet did not stay.");
      }
      if (!cash && asset.symbol !== "SOL") {
        const bag = await splHolding(who, asset.mint);
        if (bag.ui < usd) throw new Error(`${asset.symbol} is not in this wallet.`);
      }
      const out = cash
        ? await payUsdc({ owner: who, to, usd, memo: memo || "Senda USDC" })
        : asset.symbol === "SOL"
          ? { signature: await paySol({ owner: who, to, sol: usd }) }
          : await payToken({ owner: who, to, mint: asset.mint, symbol: asset.symbol, amount: usd, decimals: asset.decimals });
      setSig(out.signature);
      setFlight("land");
      rememberClear({
        desk: "send",
        title: `${asset.symbol} to ${to.slice(0, 4)}…`,
        legs: [{ side: "out", asset: asset.symbol, amount: usd, where: to }],
        feeUsd: 0,
        sig: out.signature,
        status: "signed",
      });
      noteFill({ desk: "send", symbol: asset.symbol, side: "send", usd: cash ? usd : 0, sig: out.signature });
      const ms = Math.round(performance.now() - started);
      const built = lastBuildMs();
      const lane = laneOf(built);
      const line = await noteSpan({ data: { name: "send-build", ms: built, ok: true, symbol: asset.symbol } }).catch(() => null);
      const word = lane === "desk" ? "Built" : lane === "slot" ? "Built, on the line" : "The road was slow";
      setPace(`${word} ${built} ms. You signed. The whole tap was ${ms} ms.${line ? ` Typical build ${line.p50} ms.` : ""}`);
      toast.success(`Sent. ${out.signature.slice(0, 8)}`);
    } catch (e) {
      setFlight("back");
      const ms = Math.round(performance.now() - started);
      void noteSpan({ data: { name: "send", ms, ok: false, symbol: asset.symbol } }).catch(() => undefined);
      toast.error(e instanceof Error ? e.message : "The send did not go.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {held.map((row) => (
          <button
            key={row.mint}
            type="button"
            onClick={() => setMint(row.mint)}
            className={cn("h-10 shrink-0 rounded-full px-3 text-sm font-semibold", mint === row.mint ? "bg-white text-black" : "border border-white/10")}
          >
            {row.symbol}
            {row.ui > 0 ? <span className="ml-1 font-mono text-[11px] opacity-70">{row.ui >= 1000 ? row.ui.toFixed(0) : row.ui >= 1 ? row.ui.toFixed(2) : row.ui.toPrecision(3)}</span> : null}
          </button>
        ))}
      </div>
      <label className="mt-2 block">
        <span className="sr-only">Find a token</span>
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Any token" className={`${field} font-mono`} />
      </label>
      {hits.length ? (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {hits.map((row) => (
            <button key={row.mint} type="button" onClick={() => choose(row)} className="h-9 shrink-0 rounded-full border border-white/10 px-3 text-sm">
              {row.symbol}
            </button>
          ))}
        </div>
      ) : null}
      <SendFlight phase={flight} symbol={asset.symbol} amount={shown} to={dest} />
      <label className="mt-4 block">
        <span className="text-[11px] tracking-[0.14em] text-subtle uppercase">Amount</span>
        <div className="mt-1 flex items-baseline gap-1">
          {cash ? <span className="font-mono text-5xl tabular-nums tracking-tight">$</span> : null}
          <input
            inputMode="decimal"
            value={amountText}
            onChange={(e) => onAmount(e.target.value)}
            aria-label="Amount"
            placeholder="0"
            className="senda-amount min-h-14 w-full bg-transparent font-mono text-5xl tabular-nums tracking-tight outline-none placeholder:text-white/20"
          />
        </div>
        <p className="font-mono text-xs text-subtle">{asset.symbol}{owner && asset.ui > 0 ? ` · ${asset.ui >= 1 ? asset.ui.toFixed(2) : asset.ui.toPrecision(3)} in this wallet` : ""}</p>
      </label>
      {cash ? (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {SEND_PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => pickUsd(n)}
              className={cn(
                "min-h-12 min-w-14 shrink-0 rounded-full px-4 font-mono text-sm font-semibold",
                usd === n ? "bg-accent text-accent-fg" : "border border-white/10 text-muted",
              )}
            >
              ${n}
            </button>
          ))}
        </div>
      ) : null}
      <label className="mt-3 block text-xs text-subtle">
        Their Solana address
        <input value={to} onChange={(e) => setTo(e.target.value)} className={`${field} mt-1 font-mono`} placeholder="Address" />
        {risk ? <span className={`mt-2 block ${risk.stop ? "text-down" : "text-subtle"}`}>{risk.line}</span> : null}
      </label>
      <label className="mt-3 block text-xs text-subtle">
        Note
        <input value={memo} onChange={(e) => setMemo(e.target.value)} className={`${field} mt-1`} placeholder="What this is for" />
      </label>
      <div className="mt-4 space-y-1 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-subtle">They receive</span>
          <span className="font-mono tabular-nums">{shown}</span>
        </p>
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-subtle">To</span>
          <span className="max-w-[65%] truncate font-mono">{short}</span>
        </p>
        <p className="text-subtle">You sign. The network fee is paid by the wallet.</p>
      </div>
      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          disabled={busy || !(usd > 0) || !dest || risk?.stop === true || (Boolean(owner) && asset.ui <= 0)}
          onClick={() => void send()}
          className="min-h-12 w-full rounded-full bg-accent px-5 text-base font-semibold text-accent-fg disabled:opacity-50"
        >
          {busy ? "Waiting for the wallet…" : `Send ${shown}`}
        </button>
        {cash ? (
          <button
            type="button"
            disabled={!link}
            onClick={() => {
              void navigator.clipboard.writeText(link);
              toast.success("Payment link copied.");
            }}
            className="min-h-12 w-full rounded-full border border-white/15 px-5 text-sm font-semibold disabled:opacity-40"
          >
            Copy payment link
          </button>
        ) : null}
      </div>
      {link ? <p className="mt-3 break-all font-mono text-[11px] text-subtle">{link}</p> : null}
      {pace ? <p className="mt-2 font-mono text-[11px] text-white/45">{pace}</p> : null}
      {sig ? (
        <a className="mt-2 block font-mono text-xs text-accent" href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer">
          {sig}
        </a>
      ) : null}
      {cashOut ? (
        <div className="mt-6">
          <OutRails owner={owner} />
        </div>
      ) : null}
    </div>
  );
}

function SendForm({ w }: { w: ReturnType<typeof useWallet> }) {
  const [tag, setTag] = useState("");
  const [name, setName] = useState("");
  const [ccy, setCcy] = useState<Ccy>("USD");
  const [raw, setRaw] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const amount = Number(raw) || 0;
  const again = payAgainRows(w.w.txs, w.w.contacts);
  const who = tag.trim();
  const short = !who ? "—" : who.length <= 18 ? who : `${who.slice(0, 8)}…${who.slice(-4)}`;
  const shown = ccy === "USD" ? (Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`) : formatMoney(amount, ccy);

  function setUsd(n: number) {
    setRaw(String(n));
    setCcy("USD");
  }

  function go() {
    if (busy) return;
    const t = tag.trim();
    if (!t) {
      toast.error("Who is it for?");
      return;
    }
    setBusy(true);
    const person = w.remember(name || t, t);
    const r = w.send(amount, ccy, person, note);
    setBusy(false);
    if (!r.ok) toast.error(r.error);
    else toast.success(`Recorded ${formatMoney(amount, ccy)} for ${person.tag} in this browser. Phantom did not sign.`);
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">This pocket lives in the browser. Recording it does not move USDC.</p>
      <label className="block">
        <span className="text-[11px] tracking-[0.14em] text-subtle uppercase">Person</span>
        <input
          value={tag}
          onChange={(e) => setTag(e.target.value)}
          placeholder="@someone"
          aria-label="Person"
          className={cn(field, "mt-1 text-lg")}
        />
      </label>
      {w.w.contacts.length > 0 ? (
        <div className="flex gap-1 overflow-x-auto">
          {w.w.contacts.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setTag(c.tag);
                setName(c.name);
              }}
              className="min-h-12 shrink-0 rounded-full border border-white/10 px-4 text-sm font-medium"
            >
              {c.tag}
            </button>
          ))}
        </div>
      ) : null}

      <label className="block">
        <span className="text-[11px] tracking-[0.14em] text-subtle uppercase">Amount</span>
        <div className="mt-1 flex items-end gap-3">
          {ccy === "USD" ? <span key={raw} className="senda-amount mb-1 font-mono text-5xl tabular-nums tracking-tight">$</span> : null}
          <input
            inputMode="decimal"
            value={raw}
            onChange={(e) => setRaw(e.target.value.replace(/[^0-9.]/g, ""))}
            placeholder="0"
            aria-label="Amount"
            className="senda-amount min-h-14 w-full bg-transparent font-mono text-5xl tabular-nums tracking-tight outline-none placeholder:text-white/20"
          />
          <select
            value={ccy}
            onChange={(e) => setCcy(e.target.value as Ccy)}
            aria-label="Currency"
            className="mb-1 min-h-12 rounded-full border border-white/10 bg-black/30 px-3 font-mono text-sm"
          >
            {CCYS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <p className="font-mono text-xs tabular-nums text-subtle">Available {formatMoney(w.w.balances[ccy], ccy)}</p>
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {SEND_PRESETS.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setUsd(n)}
            className={cn(
              "min-h-12 min-w-14 shrink-0 rounded-full px-4 font-mono text-sm font-semibold",
              ccy === "USD" && Number(raw) === n ? "bg-accent text-accent-fg" : "border border-white/10",
            )}
          >
            ${n}
          </button>
        ))}
      </div>

      <label className="block">
        <span className="text-[11px] tracking-[0.14em] text-subtle uppercase">Note</span>
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What this is for"
          aria-label="Note"
          className={cn(field, "mt-1")}
        />
      </label>

      <div className="space-y-1 rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-subtle">Amount</span>
          <span className="font-mono tabular-nums">{amount > 0 ? shown : "—"}</span>
        </p>
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-subtle">To</span>
          <span className="max-w-[65%] truncate font-mono">{short}</span>
        </p>
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-subtle">Note</span>
          <span className="max-w-[65%] truncate">{note.trim() || "—"}</span>
        </p>
        <p className="text-subtle">Recorded here. Phantom is not asked to sign.</p>
      </div>

      <button
        type="button"
        disabled={busy || !(amount > 0)}
        onClick={go}
        className="min-h-12 rounded-full bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
      >
        {busy ? "Recording…" : `Record ${shown}`}
      </button>

      {again.length > 0 ? (
        <div>
          <p className="text-xs font-medium text-subtle">Pay again</p>
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {again.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setTag(row.tag);
                  setName(row.name);
                  setCcy(row.ccy);
                  setRaw(String(row.amount));
                  setNote(row.note);
                }}
                className="min-w-[8.5rem] shrink-0 rounded-[22px] border border-white/10 bg-black/30 px-3 py-3 text-left"
              >
                <span className="block truncate text-sm font-semibold">{row.label}</span>
                <span className="mt-1 block font-mono text-sm tabular-nums">{formatMoney(row.amount, row.ccy)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RequestForm({ w }: { w: ReturnType<typeof useWallet> }) {
  const opened = w.w.opened?.length ? w.w.opened : ["USD"];
  const [tag, setTag] = useState("");
  const [ccy, setCcy] = useState<Ccy>("USD");
  const [raw, setRaw] = useState("");
  const amount = Number(raw) || 0;

  function go() {
    const t = tag.trim();
    if (!t) {
      toast.error("Who from?");
      return;
    }
    const who = w.remember(t, t);
    const r = w.receive(amount, ccy, who.tag, `Paid your request · ${ccy}`);
    if (r.ok) toast.success(`Recorded in this browser. Nothing arrived on-chain.`);
  }

  return (
    <div className="flex flex-col gap-3">
      <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="@someone" aria-label="Person" className={field} />
      <div className="flex gap-2">
        <input
          inputMode="decimal"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="0"
          aria-label="Amount"
          className={cn(field, "flex-1 font-mono text-lg tabular-nums")}
        />
        <select value={ccy} onChange={(e) => setCcy(e.target.value as Ccy)} aria-label="Currency" className={cn(field, "w-28 font-mono")}>
          {opened.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        disabled={!(amount > 0)}
        onClick={go}
        className="min-h-12 rounded-full bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
      >
        Request {amount > 0 ? formatMoney(amount, ccy) : ""}
      </button>
      <button
        type="button"
        disabled={!(amount > 0)}
        onClick={() => {
          const owner = w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address || "";
          if (!owner) {
            toast.error("Connect the wallet they should pay.");
            return;
          }
          const url = `${window.location.origin}/payments/accept?to=${encodeURIComponent(owner)}&amount=${encodeURIComponent(String(amount))}&memo=${encodeURIComponent(tag.trim() || "Senda")}`;
          void navigator.clipboard.writeText(url).then(
            () => toast.success("USDC link copied. They open it and sign."),
            () => toast.error("Could not copy the link."),
          );
        }}
        className="min-h-12 rounded-full border border-white/15 text-sm font-semibold disabled:opacity-40"
      >
        Copy a USDC link
      </button>
      <button
        type="button"
        disabled={!(amount > 0)}
        onClick={() => {
          const owner = w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address || "";
          void cardLink({ usd: amount, wallet: owner, method: "credit" })
            .then(async (row) => {
              await navigator.clipboard.writeText(row.url);
              toast.success(row.note || "Card page copied. They pay the dollars. USDC does not move from this.");
            })
            .catch((error) => toast.error(error instanceof Error ? error.message : "The card page did not open."));
        }}
        className="min-h-12 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40"
      >
        Card page for them
      </button>
    </div>
  );
}

function ExchangeForm({ w, fromInit }: { w: ReturnType<typeof useWallet>; fromInit: Ccy }) {
  const opened: Ccy[] = w.w.opened?.length ? w.w.opened : ["USD"];
  const [from, setFrom] = useState<Ccy>(opened.includes(fromInit) ? fromInit : "USD");
  const [to, setTo] = useState<Ccy>("EUR");
  const [raw, setRaw] = useState("");
  const amount = Number(raw) || 0;
  const r = rate(from, to, w.usdPer);
  const got = amount * r;
  const amountUsd = amount * (w.usdPer[from] || 0);
  const rev = revolutFee("fx", amountUsd, w.weekend);
  const oneToOne = (from === "USD" && to === "USDC") || (from === "USDC" && to === "USD");

  const preview = useMemo(() => got, [got]);

  function go() {
    const res = w.convert(from, to, amount);
    if (!res.ok) toast.error(res.error);
    else toast.success(`Now holding ${formatMoney(preview, to)}.`);
  }

  const choices = Array.from(new Set([...opened, from, to]));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <select value={from} onChange={(e) => setFrom(e.target.value as Ccy)} aria-label="From" className={cn(field, "font-mono")}>
          {choices.map((c) => (
            <option key={c} value={c}>
              From {c}
            </option>
          ))}
        </select>
        <select value={to} onChange={(e) => setTo(e.target.value as Ccy)} aria-label="Hold" className={cn(field, "font-mono")}>
          {CCYS.map((c) => (
            <option key={c} value={c}>
              Hold {c}
            </option>
          ))}
        </select>
      </div>
      <input
        inputMode="decimal"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder="0"
        aria-label="Amount"
        className="min-h-14 w-full bg-transparent font-mono text-4xl tabular-nums outline-none placeholder:text-white/20"
      />
      <p className="font-mono text-xs tabular-nums text-subtle">Available {formatMoney(w.w.balances[from] ?? 0, from)}</p>
      <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
        <p className="font-mono font-medium tabular-nums">You hold {formatMoney(got, to)}</p>
        <p className="mt-1 text-muted">
          {oneToOne ? "USDC ↔ USD is 1:1. No spread." : `1 ${from} = ${r.toFixed(4)} ${to} · mid-market · $0`}
        </p>
        {rev > 0 ? <p className="mt-1 text-muted">Revolut weekend/over-cap would take {formatMoney(rev)}.</p> : null}
      </div>
      <button
        type="button"
        disabled={!(amount > 0) || from === to}
        onClick={go}
        className="min-h-12 rounded-full bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
      >
        Exchange
      </button>
    </div>
  );
}

function AddForm({ w }: { w: ReturnType<typeof useWallet> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <MoneyJumps here="/payments/add" />
      <FundRails />
      <SendaWallet />
      <div className="rounded-2xl border border-white/10 p-4">
        <p className="text-sm font-semibold">Browser pocket</p>
        <p className="mt-1 text-xs text-muted">This number stays in this browser. It is not a bank deposit and it does not buy USDC. The pocket holds {formatMoney(w.w.balances.USD || 0)}. MoonPay, above, is the cash that lands on the wallet.</p>
        <button type="button" onClick={() => setOpen(true)} className="mt-3 min-h-12 rounded-full border border-white/15 px-4 text-sm font-semibold">
          Add to the pocket
        </button>
      </div>
      {open ? <AddMoneyScreen onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
