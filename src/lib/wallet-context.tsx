import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { bindDesk } from "@/lib/desk-bind";
import { openDeskUser } from "@/lib/desk-user.server";
import { readLang } from "@/lib/i18n";
import { sealGrant, unlockSeal } from "@/lib/seal";
import { useWallet } from "@/lib/use-wallet";
import { loadWalletAccount, saveWalletAccount } from "@/lib/wallet-account";
import { loadWallet, saveWallet, setTag } from "@/lib/wallet";

type WalletApi = ReturnType<typeof useWallet>;

const Ctx = createContext<WalletApi | null>(null);

function AccountName({ owner }: { owner: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let dead = false;
    setOpen(false);
    setName("");
    setNote("");
    void loadWalletAccount({ data: { wallet: owner } })
      .then((row) => {
        if (!dead && !row.displayName) setOpen(true);
      })
      .catch(() => undefined);
    return () => {
      dead = true;
    };
  }, [owner]);
  async function save(event: FormEvent) {
    event.preventDefault();
    const next = name.trim();
    if (!next) return;
    setBusy(true);
    setNote("");
    try {
      if (!sealGrant()) await unlockSeal(owner);
      const nonce = sealGrant();
      if (!nonce) throw new Error("The wallet has to sign before this account is saved.");
      const saved = await saveWalletAccount({ data: { wallet: owner, nonce, name: next, lang: readLang() === "es" ? "es" : "en" } });
      if (!saved.ok) throw new Error(saved.error);
      const titled = setTag(loadWallet(), saved.displayName || next);
      if (!("error" in titled)) {
        saveWallet(titled);
        window.dispatchEvent(new Event("senda-seal"));
      }
      setOpen(false);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "The account was not saved.");
    } finally {
      setBusy(false);
    }
  }
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end bg-black/70 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]" role="dialog" aria-label="Create account">
      <form className="w-full rounded-3xl border border-white/10 bg-[#101210] p-4" onSubmit={(event) => void save(event)}>
        <p className="font-mono text-[11px] tracking-[0.16em] text-[#d6ff4a] uppercase">Account</p>
        <h2 className="mt-1 text-2xl tracking-tight">Name this wallet</h2>
        <p className="mt-2 text-sm text-white/55">This address is the account. Documents and memory stay on it. Another wallet is another account.</p>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="Name" autoComplete="name" className="mt-4 h-12 w-full rounded-2xl border border-white/10 bg-black px-3 text-base" />
        {note ? <p className="mt-2 text-sm text-down">{note}</p> : null}
        <button type="submit" disabled={busy || name.trim().length < 1} className="mt-4 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Waiting for the wallet" : "Create account"}
        </button>
      </form>
    </div>
  );
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const api = useWallet();
  const owner = api.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  bindDesk(owner);
  useEffect(() => {
    if (!owner) return;
    void openDeskUser({ data: { wallet: owner, lang: readLang() } }).catch(() => undefined);
  }, [owner]);
  return (
    <Ctx.Provider value={api}>
      {children}
      {owner ? <AccountName owner={owner} /> : null}
    </Ctx.Provider>
  );
}

export function useWalletCtx(): WalletApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("WalletProvider missing");
  return v;
}
