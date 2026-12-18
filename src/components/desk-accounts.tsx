import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { listWorkers } from "@/lib/agent-workspace";
import { listCofferWallets, type CofferListed } from "@/lib/coffer";
import { liveSolAddress, phantomAccounts, rememberPhantom } from "@/lib/phantom";
import { armAccount, chooseAccount, chosenAccount } from "@/lib/wallets";
import { cn } from "@/lib/utils";

type Link = { label?: string; address?: string; kind?: string };

function short(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function cofferRows(remote: CofferListed[]) {
  const out: { key: string; name: string; address: string; hint: string }[] = [];
  const seen = new Set<string>();
  const add = (name: string, address: string, hint: string) => {
    if (!address || seen.has(address)) return;
    seen.add(address);
    out.push({ key: address, name, address, hint });
  };
  for (const row of remote) {
    add(row.label || "Coffer", row.address, `${row.type} · ${row.network === "mainnet-beta" ? "mainnet" : "devnet"}`);
  }
  for (const worker of listWorkers()) {
    const coffer = worker.coffer;
    if (!coffer?.address) continue;
    add(worker.name, coffer.address, `Agent · ${coffer.network === "mainnet-beta" ? "mainnet" : "devnet"}`);
  }
  return out;
}

/** Phantom accounts in this wallet, numbered, plus every Coffer wallet the service has. */
export function DeskAccounts({
  links,
  view,
  compact,
  onView,
  onLive,
}: {
  links: Link[];
  view: string;
  compact?: boolean;
  onView: (address: string) => void;
  onLive: (address: string) => void;
}) {
  const [live, setLive] = useState("");
  const [book, setBook] = useState<string[]>([]);
  const [coffer, setCoffer] = useState<CofferListed[]>([]);

  const liveRef = useRef(onLive);
  const viewRef = useRef(onView);
  liveRef.current = onLive;
  viewRef.current = onView;

  useEffect(() => {
    const note = (addr: string) => {
      if (!addr) return;
      rememberPhantom(addr);
      setBook(phantomAccounts());
      liveRef.current(addr);
    };
    const pull = () => {
      const next = liveSolAddress();
      setLive(next);
      if (next) note(next);
      else setBook(phantomAccounts());
    };
    pull();
    const phantom = (window as unknown as { phantom?: { solana?: { on?: (e: string, cb: (key: { toString: () => string } | null) => void) => void; off?: (e: string, cb: (key: { toString: () => string } | null) => void) => void } } }).phantom?.solana;
    const changed = (key: { toString: () => string } | null) => {
      const addr = key?.toString?.() || liveSolAddress();
      if (!addr) return;
      chooseAccount(addr);
      viewRef.current(addr);
      setLive(addr);
      note(addr);
    };
    phantom?.on?.("accountChanged", changed);
    const id = window.setInterval(pull, 400);
    const stop = window.setTimeout(() => window.clearInterval(id), 12000);
    return () => {
      phantom?.off?.("accountChanged", changed);
      window.clearInterval(id);
      window.clearTimeout(stop);
    };
  }, []);

  useEffect(() => {
    let live = true;
    const pull = () => {
      listCofferWallets()
        .then((rows) => {
          if (live) setCoffer(rows);
        })
        .catch(() => undefined);
    };
    pull();
    const on = () => pull();
    window.addEventListener("senda-coffer", on);
    const id = window.setInterval(pull, 20000);
    return () => {
      live = false;
      window.removeEventListener("senda-coffer", on);
      window.clearInterval(id);
    };
  }, []);

  const linked = links.filter((row) => row.address && row.kind !== "evm").map((row) => row.address || "");
  const phantom = [...book];
  for (const addr of linked) if (addr && !phantom.includes(addr)) phantom.push(addr);
  if (live && !phantom.includes(live)) phantom.unshift(live);
  const agents = cofferRows(coffer);
  const current = view || chosenAccount() || live || phantom[0] || "";

  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState({ left: 8, bottom: 64 });

  function toggle() {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPlace({ left: Math.max(8, rect.left), bottom: Math.max(8, window.innerHeight - rect.top + 8) });
    setOpen((v) => !v);
  }

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (buttonRef.current?.contains(target)) return;
      if ((target as HTMLElement | null)?.closest?.("[data-accounts]")) return;
      setOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  const label = current
    ? phantom.includes(current)
      ? `Account ${phantom.indexOf(current) + 1}`
      : agents.find((row) => row.address === current)?.name || "Account"
    : "Accounts";

  return (
    <div>
      <button ref={buttonRef} type="button" onClick={toggle} className={cn("flex items-center gap-2 rounded-xl px-1 py-1 text-left hover:bg-white/5", compact ? "mx-auto size-8 justify-center" : "w-full")}>
        {compact ? (
          <span className="text-[10px] font-semibold">{phantom.includes(current) ? phantom.indexOf(current) + 1 : "A"}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] tracking-[0.14em] text-white/40 uppercase">Accounts</span>
              <span className="block truncate text-sm font-medium">{label}</span>
            </span>
            <span className="text-[11px] text-subtle">{open ? "–" : "+"}</span>
          </>
        )}
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              data-accounts=""
              className="fixed z-[80] max-h-80 w-72 overflow-y-auto rounded-2xl border border-white/15 p-2 shadow-[0_18px_50px_rgba(0,0,0,0.85)]"
              style={{ left: place.left, bottom: place.bottom, backgroundColor: "#07080c", opacity: 1 }}
            >
          <p className="px-2 py-1 text-[10px] tracking-[0.14em] text-white/40 uppercase">Wallets</p>
          {phantom.length === 0 ? <p className="px-2 pb-2 text-xs text-white/45">Not connected</p> : null}
          <ul>
            {phantom.map((addr) => {
              const link = links.find((row) => row.address === addr);
              const kind = link?.kind || "";
              const walletName = kind === "solflare" ? "Solflare" : kind === "backpack" ? "Backpack" : kind === "phantom" || !kind ? "Phantom" : link?.label || "Wallet";
              const same = phantom.filter((item) => {
                const other = links.find((row) => row.address === item);
                const otherKind = other?.kind || "phantom";
                return (otherKind === "phantom" || !otherKind ? "Phantom" : otherKind) === (kind || "phantom");
              });
              const n = Math.max(1, same.indexOf(addr) + 1);
              return (
              <li key={addr}>
                <button
                  type="button"
                  onClick={() => {
                    armAccount(addr);
                    onView(addr);
                    setOpen(false);
                  }}
                  className={cn("flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left", addr === current ? "bg-white/10" : "hover:bg-white/5")}
                >
                  <span>
                    <span className="block text-sm font-medium">{walletName} {n}</span>
                    <span className="block font-mono text-[10px] text-subtle">{short(addr)}</span>
                  </span>
                  <span className="text-[10px] text-white/45">{addr === live ? "signs" : "view"}</span>
                </button>
              </li>
              );
            })}
          </ul>
          <p className="mt-2 px-2 py-1 text-[10px] tracking-[0.14em] text-white/40 uppercase">Coffer</p>
          {agents.length === 0 ? <p className="px-2 pb-2 text-xs text-white/45">None yet. A wallet shows here when it is made.</p> : null}
          <ul>
            {agents.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  onClick={() => {
                    chooseAccount(row.address);
                    onView(row.address);
                    setOpen(false);
                  }}
                  className={cn("w-full rounded-lg px-2 py-2 text-left", row.address === current ? "bg-white/10" : "hover:bg-white/5")}
                >
                  <span className="block truncate text-sm font-medium">{row.name}</span>
                  <span className="block font-mono text-[10px] text-subtle">{short(row.address)} · {row.hint}</span>
                </button>
              </li>
            ))}
          </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
