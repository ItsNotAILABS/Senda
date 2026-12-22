import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app-shell";
import { WalletChat } from "@/components/wallet-chat";
import { connectPhantom } from "@/lib/phantom";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";
import { useEffect, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/chat")({
  component: Page,
});

function Page() {
  const wallet = useWallet();
  const linked = wallet.w.links.find((row) => row.kind === "phantom" || row.kind === "solana")?.address ?? "";
  const [owner, setOwner] = useState(linked);

  useEffect(() => {
    if (linked) setOwner(linked);
  }, [linked]);
  const [busy, setBusy] = useState(false);

  async function connect() {
    setBusy(true);
    try {
      const addr = await connectPhantom();
      const kept = wallet.linkChain(addr, "Phantom", "phantom");
      if (!kept.ok && kept.error !== "Already linked.") throw new Error(kept.error || "The wallet did not stay.");
      setOwner(addr);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Phantom did not connect.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <div className="lg:px-4">
        {owner ? (
          <WalletChat owner={owner} />
        ) : (
          <>
            <p className="text-[11px] tracking-[0.16em] text-white/40 uppercase">Lockmail</p>
            <h1 className="mt-1 text-3xl tracking-tight">A message to a wallet</h1>
            <button type="button" disabled={busy} onClick={() => void connect()} className="mt-4 h-12 rounded-full bg-white px-5 text-sm font-semibold text-black">
              {busy ? "Waiting" : "Connect the wallet that talks"}
            </button>
          </>
        )}
      </div>
    </AppShell>
  );
}
