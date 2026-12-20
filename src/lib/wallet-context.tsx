import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { bindDesk } from "@/lib/desk-bind";
import { openDeskUser } from "@/lib/desk-user.server";
import { readLang } from "@/lib/i18n";
import { useWallet } from "@/lib/use-wallet";

type WalletApi = ReturnType<typeof useWallet>;

const Ctx = createContext<WalletApi | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const api = useWallet();
  const owner = api.w.links.find((l) => l.kind === "phantom" || l.kind === "solana")?.address ?? "";
  bindDesk(owner);
  const [epoch, setEpoch] = useState(0);
  useEffect(() => {
    const open = () => setEpoch((n) => n + 1);
    window.addEventListener("senda-seal", open);
    return () => window.removeEventListener("senda-seal", open);
  }, []);
  useEffect(() => {
    if (!owner) return;
    void openDeskUser({ data: { wallet: owner, lang: readLang() } }).catch(() => undefined);
  }, [owner]);
  return (
    <Ctx.Provider value={api}>
      <div key={`${epoch}:${owner}`}>{children}</div>
    </Ctx.Provider>
  );
}

export function useWalletCtx(): WalletApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("WalletProvider missing");
  return v;
}
