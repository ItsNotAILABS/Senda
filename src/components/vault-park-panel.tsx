import { useEffect, useState } from "react";
import { toast } from "sonner";
import { listCofferWallets, type CofferListed } from "@/lib/coffer";
import { connectPhantom, liveSolAddress, phantomAccounts, pickOwner, readChain, type ChainWallet } from "@/lib/phantom";
import { sealState } from "@/lib/seal";
import { shortPk } from "@/lib/senda-keys";
import { paySol, payUsdc } from "@/lib/solana-pay";
import { cn } from "@/lib/utils";
import { readPark, sameAddress, solAddress, writePark, type VaultPark } from "@/lib/vault-park";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

type Asset = "USDC" | "SOL";

/** USDC or SOL moved to a second address. Phantom signs. This screen does not hold a key. */
export function VaultParkPanel() {
  const wallet = useWallet();
  const [park, setPark] = useState<VaultPark | null>(null);
  const [draft, setDraft] = useState("");
  const [label, setLabel] = useState("Vault");
  const [amount, setAmount] = useState("");
  const [asset, setAsset] = useState<Asset>("USDC");
  const [held, setHeld] = useState<ChainWallet | null>(null);
  const [reading, setReading] = useState(false);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState("");
  const [seal, setSeal] = useState(sealState());
  const [coffers, setCoffers] = useState<CofferListed[]>([]);
  const connected = liveSolAddress() || pickOwner(wallet.w.links);

  useEffect(() => setPark(readPark()), []);
  useEffect(() => {
    const sync = () => setSeal(sealState());
    window.addEventListener("senda-seal", sync);
    return () => window.removeEventListener("senda-seal", sync);
  }, []);
  useEffect(() => {
    let live = true;
    listCofferWallets()
      .then((rows) => {
        if (live) setCoffers(rows);
      })
      .catch(() => {
        if (live) setCoffers([]);
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!park?.address) {
      setHeld(null);
      setReading(false);
      return;
    }
    let live = true;
    setReading(true);
    readChain(park.address)
      .then((row) => {
        if (live) setHeld(row);
      })
      .catch(() => {
        if (live) setHeld(null);
      })
      .finally(() => {
        if (live) setReading(false);
      });
    return () => {
      live = false;
    };
  }, [park?.address, tick]);

  const usdc = held?.tokens.find((t) => t.symbol === "USDC")?.ui ?? 0;
  const signingVault = Boolean(park && connected && sameAddress(connected, park.address));
  const choices = otherAddresses(connected, wallet.w.links, coffers);

  function save(address: string, name: string) {
    let next = "";
    try {
      next = solAddress(address);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "That is not a Solana address.");
      return;
    }
    if (connected && sameAddress(connected, next)) {
      toast.error("The vault is a second address. Not this wallet.");
      return;
    }
    const trading = connected && !sameAddress(connected, next) ? connected : park?.trading;
    const row = writePark({ address: next, label: name || "Vault", trading });
    setPark(row);
    setDraft("");
    toast.success("Vault address saved. Nothing moved yet.");
  }

  function tradingOf(row: VaultPark): string {
    if (row.trading && !sameAddress(row.trading, row.address)) return row.trading;
    const book = [
      ...wallet.w.links.filter((l) => l.kind === "phantom" || l.kind === "solana").map((l) => l.address),
      ...phantomAccounts(),
    ];
    return book.find((a) => a && !sameAddress(a, row.address)) || "";
  }

  async function signer(): Promise<string> {
    const live = liveSolAddress() || pickOwner(wallet.w.links);
    if (live) return live;
    return connectPhantom();
  }

  async function parkFunds() {
    if (!park) return toast.error("Name the vault address first.");
    const n = Number(amount);
    if (!(n > 0)) return toast.error("Enter an amount.");
    setBusy("park");
    try {
      const owner = await signer();
      if (sameAddress(owner, park.address)) {
        toast.error("Switch to the trading wallet. This address is the vault.");
        return;
      }
      if (asset === "USDC") {
        const done = await payUsdc({ owner, to: park.address, usd: n, memo: "park" });
        toast.success(`Parked $${n.toFixed(2)}. ${done.signature.slice(0, 8)}… It left the trading wallet.`);
      } else {
        const sig = await paySol({ owner, to: park.address, sol: n });
        toast.success(`Parked ${n} SOL. ${sig.slice(0, 8)}… It left the trading wallet.`);
      }
      setPark(writePark({ address: park.address, label: park.label, trading: owner }));
      setTick((t) => t + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The park did not sign.");
    } finally {
      setBusy("");
    }
  }

  async function bringBack() {
    if (!park) return;
    const owner = liveSolAddress() || pickOwner(wallet.w.links);
    if (!owner || !sameAddress(owner, park.address)) {
      toast.error("The vault address has to be the one that signs the return.");
      return;
    }
    const n = Number(amount);
    if (!(n > 0)) return toast.error("Enter an amount.");
    const to = tradingOf(park);
    if (!to) return toast.error("No trading address on this phone. Link it, then connect the vault to sign.");
    setBusy("back");
    try {
      writePark({ address: park.address, label: park.label, trading: to });
      if (asset === "USDC") {
        const done = await payUsdc({ owner, to, usd: n, memo: "park return" });
        toast.success(`Signed back $${n.toFixed(2)}. ${done.signature.slice(0, 8)}…`);
      } else {
        const sig = await paySol({ owner, to, sol: n });
        toast.success(`Signed back ${n} SOL. ${sig.slice(0, 8)}…`);
      }
      setPark(readPark());
      setTick((t) => t + 1);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The return did not sign.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="glass rounded-[22px] p-4">
      <p className="text-[11px] tracking-[0.16em] text-white/45 uppercase">Park</p>
      <h2 className="mt-1 text-lg font-semibold">A second address.</h2>
      <p className="mt-1 text-sm text-white/60">Swaps and agents will not spend this address.</p>
      {park && coffers.some((row) => sameAddress(row.address, park.address)) ? (
        <p className="mt-1 text-sm text-white/60">Coffer holds this key. This screen does not ask it to send.</p>
      ) : null}

      <p className="mt-3 font-mono text-sm">
        {park ? (
          <>
            {shortPk(park.address)}
            <span className="text-white/45"> · {park.label}</span>
          </>
        ) : (
          <span className="text-white/45">No vault address yet.</span>
        )}
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-black/30 px-3 py-3">
          <p className="text-[11px] text-white/45">Parked USDC</p>
          <p className="mt-1 font-mono text-xl">{!park || reading ? "—" : `$${usdc.toFixed(2)}`}</p>
        </div>
        <div className="rounded-2xl bg-black/30 px-3 py-3">
          <p className="text-[11px] text-white/45">Parked SOL</p>
          <p className="mt-1 font-mono text-xl">{!park || reading ? "—" : held ? held.sol.toFixed(4) : "—"}</p>
        </div>
      </div>
      {park && !reading && !held ? <p className="mt-2 text-xs text-white/45">Could not read that address.</p> : null}

      <label className="mt-3 block text-xs text-white/45">
        Vault address
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value.trim())}
          placeholder="Paste a second Solana address"
          spellCheck={false}
          className="mt-1 min-h-11 w-full rounded-full border border-white/10 bg-black/40 px-4 font-mono text-xs outline-none"
        />
      </label>
      <label className="mt-2 block text-xs text-white/45">
        Label
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="mt-1 min-h-11 w-full rounded-full border border-white/10 bg-black/40 px-4 text-sm outline-none"
        />
      </label>
      {choices.length > 0 ? (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {choices.map((row) => (
            <button
              key={row.address}
              type="button"
              onClick={() => {
                setDraft(row.address);
                if (row.label) setLabel(row.label);
              }}
              className="min-h-9 shrink-0 rounded-full bg-black/40 px-3 font-mono text-[11px] text-white/80"
            >
              {row.label} {shortPk(row.address)}
            </button>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => save(draft, label)}
        className="mt-2 min-h-11 rounded-full border border-white/15 px-4 text-sm font-semibold"
      >
        Save address
      </button>

      <div className="mt-4 flex items-center gap-2">
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
          aria-label="Amount to park"
          placeholder="0"
          className="min-h-12 min-w-0 flex-1 rounded-full border border-white/10 bg-black/40 px-4 font-mono text-lg outline-none"
        />
        {(["USDC", "SOL"] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setAsset(id)}
            className={cn("min-h-11 rounded-full px-3 text-sm font-semibold", asset === id ? "bg-accent text-accent-fg" : "bg-black/40 text-white/70")}
          >
            {id}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={busy !== ""}
          onClick={() => void parkFunds()}
          className="min-h-11 flex-1 rounded-full bg-accent text-sm font-semibold text-accent-fg disabled:opacity-40"
        >
          {busy === "park" ? "Waiting on Phantom" : "Park"}
        </button>
        <button
          type="button"
          disabled={busy !== "" || !park}
          onClick={() => void bringBack()}
          className="min-h-11 flex-1 rounded-full border border-white/15 text-sm font-semibold disabled:opacity-40"
        >
          {busy === "back" ? "Waiting on Phantom" : "Bring back"}
        </button>
      </div>
      {park && !signingVault ? <p className="mt-2 text-sm text-white/60">The vault address has to be the one that signs the return.</p> : null}

      <div className="mt-4 border-t border-white/10 pt-3">
        <p className="text-[11px] tracking-[0.16em] text-white/45 uppercase">{seal.open ? "Open" : "Locked"}</p>
        <p className="mt-1 text-sm text-white/60">What is sealed stays on this phone. The key is the visit. It is not the SOL.</p>
      </div>
    </section>
  );
}

function otherAddresses(
  connected: string,
  links: Array<{ kind: string; address: string; label: string }>,
  coffers: CofferListed[],
): Array<{ address: string; label: string }> {
  const out: Array<{ address: string; label: string }> = [];
  const seen = new Set<string>();
  const add = (address: string, label: string) => {
    if (!address || address.length < 32 || seen.has(address)) return;
    if (connected && sameAddress(connected, address)) return;
    seen.add(address);
    out.push({ address, label });
  };
  for (const link of links) {
    if (link.kind === "phantom" || link.kind === "solana") add(link.address, link.label || "Linked");
  }
  for (const address of phantomAccounts()) add(address, "Phone");
  for (const row of coffers) add(row.address, row.label || "Coffer");
  return out.slice(0, 8);
}
