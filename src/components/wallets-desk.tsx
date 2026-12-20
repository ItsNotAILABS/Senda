import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ChevronDown, ChevronsUpDown, Wallet as WalletIcon } from "lucide-react";
import { WalletMark } from "@/components/wallet-mark";
import { WALLET_BROWSE_UNAVAILABLE } from "@/lib/wallet-browse";
import { usePhantomBrowse } from "@/lib/use-phantom-browse";
import { MoneyBar } from "@/components/money-bar";
import { connectWallet, chooseAccount, detectWallets, hostWallet, type WalletChoice, type WalletId } from "@/lib/wallets";
import { AccountBar } from "@/components/account-bar";
import { insideWalletApp, isPhoneBrowser, openWalletBrowser } from "@/lib/mobile-wallet";
import { robinhoodBuyingPowerUrl } from "@/lib/robinhood";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { AddressBook } from "@/components/address-book";
import { Link } from "@tanstack/react-router";
import { ReceiveBook } from "@/components/receive-book";
import { AndroidInstall } from "@/components/android-install";
import { EarnDesk } from "@/components/earn-desk";
import { ProductionWallets } from "@/components/production-wallets";
import { MoveService } from "@/components/move-service";
import { SeatLine } from "@/components/multi-seat";
import { cn } from "@/lib/utils";

const MOBILE_PROVIDERS = ["phantom", "solflare", "backpack", "okx", "trust", "coinbase-sol"] as const;
const isMobileProvider = (id: WalletId): id is typeof MOBILE_PROVIDERS[number] => (MOBILE_PROVIDERS as readonly WalletId[]).includes(id);
const CONTROL = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent";
const shortAddress = (value: string) => value.length > 12 ? value.slice(0, 5) + "…" + value.slice(-5) : value;

function WalletTools({ title, children }: { title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details onToggle={(e) => setExpanded(e.currentTarget.open)} className="group border-b border-white/10">
      <summary className={cn("flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-md text-sm font-semibold marker:content-none", CONTROL)}>
        {title}<ChevronDown className="size-4 text-muted group-open:rotate-180" aria-hidden="true" />
      </summary>
      {expanded ? <div className="space-y-3 pb-5">{children}</div> : null}
    </details>
  );
}

function CofferTools() {
  const [opened, setOpened] = useState(false);
  if (opened) return <ProductionWallets />;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted">This can open or create dedicated wallets held by Coffer, separate from your connected wallet.</p>
      <button type="button" onClick={() => setOpened(true)} className={cn("min-h-11 rounded-full border border-white/15 px-4 text-xs font-semibold", CONTROL)}>
        Open or create Coffer wallets
      </button>
    </div>
  );
}

export function WalletsDesk({ view = "all" }: { view?: "all" | "connect" | "power" }) {
  const w = useWallet();
  const [choices, setChoices] = useState<WalletChoice[]>(() => []);
  const [busy, setBusy] = useState<string | null>(null);
  const [network, setNetwork] = useState<WalletChoice["chain"]>("solana");
  const [phone, setPhone] = useState(false);
  const [host, setHost] = useState<WalletId | null>(null);
  const [showMore, setShowMore] = useState(false);
  const phantomHref = usePhantomBrowse();
  useEffect(() => {
    const sync = () => {
      const inside = insideWalletApp();
      setPhone(isPhoneBrowser() && !inside);
      setHost(inside ? hostWallet() : null);
      setChoices(detectWallets());
    };
    sync();
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);
  const available = (c: WalletChoice) => c.installed || c.id === host || (phone && isMobileProvider(c.id) && (c.id !== "phantom" || Boolean(phantomHref)));
  const linkedCount = w.w.links.length;
  const preferred = choices.filter((c) => c.chain === network).sort((a, b) => Number(available(b)) - Number(available(a)));
  const visibleChoices = !showMore && network === "solana" ? preferred.slice(0, 3) : preferred;

  const [usd, setUsd] = useState(50);
  const sol = w.w.links.find((l) => l.kind === "phantom" || l.kind === "solana");

  async function go(c: WalletChoice) {
    const latest = detectWallets().find((choice) => choice.id === c.id);
    if (phone && !latest?.installed && isMobileProvider(c.id)) {
      if (!openWalletBrowser(c.id)) toast.error(WALLET_BROWSE_UNAVAILABLE);
      return;
    }
    setBusy(c.id);
    try {
      const got = await connectWallet(c.id);
      const kind = got.chain === "evm" ? "evm" : c.id === "phantom" ? "phantom" : "solana";
      const r = w.linkChain(got.address, got.label, kind);
      chooseAccount(got.address);
      if (!r.ok && r.error !== "Already linked.") toast.error(r.error);
      else {
        if (got.chain === "solana") w.openCurrency("SOL");
        toast.success(`${got.label} is on the desk.`);
        setChoices(detectWallets());
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not connect.");
    } finally {
      setBusy(null);
    }
  }

  function robinhood() {
    if (!sol) {
      toast.error("Connect Phantom or another Solana wallet first. That address receives the USDC.");
      return;
    }
    const url = robinhoodBuyingPowerUrl({ wallet: sol.address, usd, origin: window.location.origin });
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-3 px-3 py-3 lg:px-4">
      {view === "power" ? null : (
      <>
      <div className="mx-auto w-full max-w-[52rem] px-1 pb-9 sm:px-4">
        <header className="relative isolate overflow-hidden py-7 sm:py-10">
          <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-20 -z-10 size-[320px] rounded-full bg-[radial-gradient(circle,rgba(168,133,250,.21),transparent_68%)]" />
          <svg viewBox="0 0 160 124" className="pointer-events-none absolute -top-1 right-0 -z-10 h-32 w-40 text-[#b7a7ff] opacity-35 sm:right-7 sm:h-40 sm:w-52" aria-hidden="true" fill="none">
            <ellipse cx="80" cy="62" rx="67" ry="29" transform="rotate(-27 80 62)" stroke="currentColor" strokeWidth=".8"/>
            <ellipse cx="80" cy="62" rx="67" ry="29" transform="rotate(27 80 62)" stroke="currentColor" strokeWidth=".8"/>
            <circle cx="80" cy="62" r="16" stroke="currentColor" strokeWidth=".8"/><circle cx="121" cy="29" r="2.8" fill="#d6ff4a"/><circle cx="29" cy="83" r="2" fill="currentColor"/>
          </svg>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[.16em] text-[#c1b6e9] uppercase">
            <WalletIcon className="size-3.5" aria-hidden="true" /> Senda
          </p>
          <h1 className="font-display text-[clamp(2.4rem,10vw,4.1rem)] leading-none tracking-[-.065em]">Wallets</h1>
          <p className="mt-3 text-sm text-muted">Connect the wallet you already use.</p>
        </header>

        <section aria-labelledby="wallets-connect-heading" className="border-t border-white/12">
          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-4 pb-1">
            <h2 id="wallets-connect-heading" className="text-lg font-semibold">Connect a wallet</h2>
            <div className="flex items-center gap-1 rounded-full bg-white/[.055] p-1" role="group" aria-label="Wallet network">
              {([["solana", "Solana"], ["evm", "Ethereum"]] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={network === key} onClick={() => { setNetwork(key); setShowMore(false); }}
                  className={cn("min-h-11 rounded-full px-3 text-xs font-semibold", network === key ? "bg-white/13 text-fg" : "text-muted hover:text-fg", CONTROL)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <ul className="divide-y divide-white/[.085]" aria-label={network === "solana" ? "Solana wallet providers" : "Ethereum wallet providers"}>
            {visibleChoices.map((c) => {
              const enabled = available(c);
              const href = phone && c.id === "phantom" && !c.installed ? phantomHref : null;
              const state = busy === c.id ? "Opening…" : c.installed || c.id === host ? "Connect" : enabled ? "Open app" : "Not available";
              const classes = cn("flex min-h-[3.75rem] w-full items-center gap-3 rounded-md px-1 text-left hover:bg-white/[.035] disabled:hover:bg-transparent", CONTROL);
              const body = <>
                <WalletMark id={c.id} size={35} />
                <span className="min-w-0 flex-1 text-sm font-semibold">{c.name}</span>
                <span className={cn("text-xs font-medium", enabled ? "text-accent" : "text-muted")}>{state}</span>
                {enabled ? <ArrowUpRight className="size-3.5 text-accent" aria-hidden="true" /> : null}
              </>;
              return <li key={c.id}>
                {href ? <a href={href} className={classes} aria-label="Open Phantom on this Senda page">{body}</a> :
                  <button type="button" disabled={busy !== null || !enabled} onClick={() => void go(c)} className={classes}>{body}</button>}
              </li>;
            })}
            {!visibleChoices.length ? <li className="py-4 text-sm text-muted" role="status">Checking wallet availability…</li> : null}
          </ul>
          {network === "solana" && preferred.length > 3 ? (
            <button type="button" aria-expanded={showMore} onClick={() => setShowMore(!showMore)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-md text-xs font-semibold text-muted hover:text-fg", CONTROL)}>
              <ChevronsUpDown className="size-3.5" aria-hidden="true" /> {showMore ? "Show fewer wallets" : "All Solana wallets"}
            </button>
          ) : null}
        </section>

        <section aria-labelledby="wallets-linked-heading" className="mt-5 border-t border-white/12 pt-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id="wallets-linked-heading" className="text-lg font-semibold">On this device</h2>
            <Link to="/wallets/activity" className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-md text-xs font-semibold text-accent", CONTROL)}>
              Activity <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {!linkedCount ? <p className="pb-4 text-sm text-muted">No linked wallets</p> : (
            <ul className="divide-y divide-white/10">
              {w.w.links.map((item) => (
                <li key={item.address} className="flex min-h-[3.75rem] items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.label}</p>
                    <p className="text-xs text-muted" title={item.address}>{shortAddress(item.address)}</p>
                  </div>
                  <button type="button" aria-label={"Remove " + item.label + " " + shortAddress(item.address)} onClick={() => w.unlink(item.address)} className={cn("min-h-11 shrink-0 rounded-md px-1 text-xs text-muted hover:text-fg", CONTROL)}>Remove</button>
                </li>
              ))}
            </ul>
          )}
          {linkedCount ? <>
            <MoneyBar />
            <AccountBar links={w.w.links} />
            <SeatLine links={w.w.links} usd={25} />
          </> : null}
        </section>

        <div className="mt-3 border-t border-white/10">
          {!linkedCount ? <WalletTools title="Accounts & balances"><MoneyBar /><AccountBar links={w.w.links} /></WalletTools> : null}
          <WalletTools title="Receive & address book"><ReceiveBook /><AddressBook /></WalletTools>
          <WalletTools title="Wallet tools"><MoveService /><EarnDesk /><AndroidInstall />
            <Link to="/listing" className={cn("inline-flex min-h-11 items-center gap-2 rounded-md text-sm text-accent", CONTROL)}><ArrowDownLeft className="size-4" aria-hidden="true" /> Play listing</Link>
          </WalletTools>
          <WalletTools title="Coffer wallets"><CofferTools /></WalletTools>
        </div>
        <p className="mt-5 text-xs leading-relaxed text-muted">Your connected wallet keeps its keys and approves its own transactions.</p>
      </div>
      </>
      )}
      {view === "connect" ? null : (
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5 sm:p-8">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Robinhood</p>
        <h2 className="mt-2 text-3xl tracking-tight">Buying power into USDC.</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Robinhood opens. You confirm there. USDC is aimed at {sol ? `${sol.address.slice(0, 4)}…${sol.address.slice(-4)}` : "the Solana wallet you connect"}. It does not sit in a Senda balance.
        </p>
        <label className="mt-4 block text-xs text-subtle">
          Dollars
          <input value={usd} onChange={(e) => setUsd(Math.max(1, Number(e.target.value) || 0))} inputMode="decimal" className="mt-1 min-h-12 w-40 rounded-2xl border border-white/10 bg-black/40 px-4 font-mono text-sm outline-none" />
        </label>
        <button type="button" onClick={robinhood} className="mt-4 min-h-12 rounded-full bg-accent px-5 text-sm font-semibold text-accent-fg">
          Open Robinhood
        </button>
      </section>
      )}
    </div>
  );
}
