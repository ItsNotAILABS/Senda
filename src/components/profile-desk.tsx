import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { WalletLedger } from "@/components/wallet-ledger";
import { BadgeBoard } from "@/components/badge-board";
import { PayQr } from "@/components/pay-qr";
import { keptBears } from "@/lib/bear-book";
import { openBearer } from "@/lib/bear-link";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { pickOwner } from "@/lib/phantom";
import { readKit } from "@/lib/profile-kit";
import { loadWalletAccount } from "@/lib/wallet-account";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { sealOpen } from "@/lib/seal";

function short(s: string): string {
  if (s.length < 12) return s;
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

export function ProfileDesk() {
  const user = useCurrentUser();
  const wallet = useWallet();
  const owner = pickOwner(wallet.w.links);
  const fallback = user?.isDevFallback === true;
  const name = fallback ? "No account" : user?.displayName || "Signed out";
  const mail = fallback ? "" : user?.primaryEmail || "";
  const [badge, setBadge] = useState("");
  const [accountName, setAccountName] = useState("");
  const title = accountName || (owner ? short(owner) : name);
  const [bears, setBears] = useState(keptBears(""));
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const pull = () => setBadge(readKit().badge);
    pull();
    window.addEventListener("senda-kit", pull);
    if (owner) {
      void loadWalletAccount({ data: { wallet: owner } })
        .then((row) => setAccountName(row.displayName))
        .catch(() => undefined);
    }
    return () => window.removeEventListener("senda-kit", pull);
  }, [owner, user]);
  useEffect(() => {
    const pull = () => {
      setOpen(sealOpen());
      setBears(keptBears(""));
    };
    pull();
    window.addEventListener("senda-seal", pull);
    window.addEventListener("focus", pull);
    return () => {
      window.removeEventListener("senda-seal", pull);
      window.removeEventListener("focus", pull);
    };
  }, []);
  return (
    <main className="space-y-3 px-3 py-3 lg:px-4">
      <header className="flex items-start gap-3">
        <span className="size-12 shrink-0 overflow-hidden rounded-2xl bg-white">
          <img src={badge || "/markets/long.jpg"} alt="" className="size-full object-cover" />
        </span>
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Profile</p>
          <h1 className="text-3xl tracking-tight">{title}</h1>
          {mail ? <p className="text-sm text-muted">{mail}</p> : null}
        </div>
      </header>
      <section className="rounded-2xl border border-white/10 p-4">
        {owner ? (
          <p className="text-sm text-muted">
            This address is the account. The same wallet on another phone is this account. A sign-in email is not.
          </p>
        ) : fallback ? (
          <p className="text-sm text-muted">
            This is not you. Sign-in is off, so the app was printing Dev User and dev@example.com. That address was never onboarded. There is no Senda account, no KYC, and no profile that follows you to another computer. The wallet is what signs.
          </p>
        ) : user ? (
          <p className="text-sm text-muted">
            This is only the sign-in email. There is still no onboarding and no KYC. A trade is signed by the wallet, not by this name.
          </p>
        ) : (
          <p className="text-sm text-muted">No session. There is still no onboarding. Connect a wallet to sign.</p>
        )}
        <p className="mt-3 font-mono text-xs text-subtle">{owner ? `Signer ${short(owner)}` : "No wallet connected."}</p>
        <Link to="/vault/lens" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent">
          Position is the wallet, not this chip
        </Link>
      </section>
      <WalletLedger owner={owner} />
      <section className="rounded-2xl border border-white/10 p-4">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Bearers</p>
        <h2 className="mt-1 text-xl tracking-tight">Codes this wallet issued</h2>
        {bears.length ? (
          <ul className="mt-3 space-y-3">
            {bears.map((row) => {
              const opened = openBearer(row.token);
              const href = `${typeof window === "undefined" ? "" : window.location.origin}/c/${encodeURIComponent(row.token)}`;
              return (
                <li key={row.token} className="rounded-2xl border border-white/10 p-3">
                  <div className="flex items-start gap-3">
                    {row.carrier === "qr" ? <PayQr value={href} /> : null}
                    <div className="min-w-0">
                      <p className="font-semibold">{opened?.label || "Bearer"}{row.face ? ` · $${row.face}` : ""}</p>
                      <p className="mt-1 break-all font-mono text-[11px] text-white/45">{opened?.address || "The code did not read."}</p>
                      {row.signature ? (
                        <a href={`https://solscan.io/tx/${row.signature}`} className="mt-1 block font-mono text-[11px] text-white/45">{row.signature.slice(0, 8)}…</a>
                      ) : null}
                      <a href={href} className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-accent">Open this code</a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-white/55">{open ? "None yet. A bearer issued from this phone stays here after the page reloads." : "Sign in. The codes this phone issued stay in the vault until this visit is open."}</p>
        )}
      </section>
      <BadgeBoard />
      <Link to="/esim" className="flex items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-[#101210] px-4 py-4">
        <span>
          <span className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">eSIM</span>
          <span className="mt-1 block text-lg font-semibold">Travel line</span>
          <span className="mt-1 block text-sm text-white/50">Install, refresh, and add data live on the eSIM tab.</span>
        </span>
        <span className="text-[#d6ff4a]">→</span>
      </Link>
    </main>
  );
}
