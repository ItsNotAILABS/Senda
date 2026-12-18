import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WalletMark } from "@/components/wallet-mark";
import { isPhoneBrowser } from "@/lib/mobile-wallet";
import { connectWallet, detectWallets, leadWallet, setLeadWallet, type WalletChoice, type WalletId } from "@/lib/wallets";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { shortPk } from "@/lib/senda-keys";
import { cn } from "@/lib/utils";

export function WalletPicker({ onPicked }: { onPicked?: () => void }) {
  const w = useWallet();
  const [choices, setChoices] = useState<WalletChoice[]>(() => detectWallets());
  const [lead, setLead] = useState<WalletId>("phantom");
  const [busy, setBusy] = useState<string | null>(null);
  const phone = isPhoneBrowser();
  useEffect(() => setLead(leadWallet()), []);
  const missing = choices.filter((c) => !c.installed);
  const shown = choices
    .filter((c) => c.chain === "solana")
    .slice()
    .sort((a, b) => Number(b.id === lead) - Number(a.id === lead));
  const leads = choices.filter((c) => c.chain === "solana" && (c.installed || c.id === "phantom" || c.id === "solflare" || c.id === "backpack"));

  async function go(c: WalletChoice) {
    setBusy(c.id);
    const release = window.setTimeout(() => setBusy(null), 1600);
    try {
      const got = await connectWallet(c.id);
      window.clearTimeout(release);
      const kind = got.chain === "evm" ? "evm" : c.id === "phantom" ? "phantom" : "solana";
      if (got.chain === "solana") {
        setLeadWallet(c.id);
        setLead(c.id);
      }
      const r = w.linkChain(got.address, got.label, kind);
      if (!r.ok && r.error !== "Already linked.") toast.error(r.error);
      else {
        if (got.chain === "solana") w.openCurrency("SOL");
        toast.success(`${got.label} · ${shortPk(got.address)}`);
        setChoices(detectWallets());
        onPicked?.();
      }
    } catch (e) {
      window.clearTimeout(release);
      toast.error(e instanceof Error ? e.message : "Could not connect.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="glass-dark rounded-[28px] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Wallets</p>
      <h2 className="mt-1 text-lg font-semibold">Connect</h2>
      <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
        {leads.map((row) => (
          <button
            key={row.id}
            type="button"
            disabled={busy !== null}
            onClick={() => {
              setLeadWallet(row.id);
              setLead(row.id);
              void go(row);
            }}
            className={cn(
              "flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold",
              lead === row.id ? "gloss-yellow" : "glass-dark text-white",
            )}
          >
            <WalletMark id={row.id} size={22} />
            {row.name}
          </button>
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {shown.map((c) => {
          const linked = w.w.links.find((l) => l.label === c.name);
          const opens = phone && !c.installed && (c.id === "phantom" || c.id === "solflare" || c.id === "backpack" || c.id === "okx" || c.id === "trust" || c.id === "coinbase-sol");
          const status = busy === c.id ? "Opening" : linked ? shortPk(linked.address) : opens ? "Open" : c.installed ? "Connect" : "Not installed";
          const live = linked || opens || c.installed;
          return (
            <li key={c.id}>
              <button
                type="button"
                disabled={busy !== null || !live}
                onClick={() => void go(c)}
                className={cn("flex min-h-16 w-full items-center gap-3 rounded-2xl border border-white/10 bg-[#0c0e0b] px-3 text-left", !live && "opacity-80")}
              >
                <WalletMark id={c.id} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{c.name}</span>
                  <span className="block text-xs text-white/45">{c.chain === "solana" ? "Solana" : "Ethereum"}{lead === c.id ? " · opens first" : ""}</span>
                </span>
                <span className={cn("rounded-full px-3 py-1 text-[11px] font-semibold", live && !linked ? "gloss-yellow" : "text-white/70")}>{status}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {phone ? (
        <p className="mt-3 text-xs text-white/40">
          <a className="underline" href="https://apps.apple.com/app/phantom-crypto-wallet/id1598432977">Phantom</a>
          {" · "}
          <a className="underline" href="https://apps.apple.com/app/solflare/id1580902717">Solflare</a>
        </p>
      ) : missing.length > 0 ? (
        <p className="mt-3 text-xs text-white/35">{missing.map((m) => m.name).join(" · ")}</p>
      ) : null}
    </section>
  );
}
