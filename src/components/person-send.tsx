import { useEffect, useState } from "react";
import { toast } from "sonner";
import { personApps, personPlan, personQuote } from "@/lib/person-pay";

type App = { id: string; currencies: string[]; hint: string };
type Plan = Awaited<ReturnType<typeof personPlan>>;

const FIRST = ["venmo", "cashapp", "chime", "revolut", "wise", "paypal", "zelle"];

function label(id: string): string {
  if (id === "cashapp") return "Cash App";
  if (id === "chime") return "Chime";
  if (id === "revolut") return "Revolut";
  if (id === "xmoney") return "X Money";
  return id.slice(0, 1).toUpperCase() + id.slice(1);
}

type Evm = { request: (args: { method: string; params?: unknown[] }) => Promise<unknown>; providers?: Evm[] };

function wallet(): Evm {
  const eth = (window as unknown as { ethereum?: Evm }).ethereum;
  const list = eth?.providers?.length ? eth.providers : eth ? [eth] : [];
  const found = list[0];
  if (!found) throw new Error("An Ethereum wallet is not in this browser. Phantom on Solana cannot sign this.");
  return found;
}

async function sendOnBase(from: string, tx: { to: string; data: string; value: string }) {
  const provider = wallet();
  await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x2105" }] }).catch(async (err: { code?: number }) => {
    if (err?.code !== 4902) throw err;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: "0x2105", chainName: "Base", nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: ["https://mainnet.base.org"] }],
    });
  });
  const value = BigInt(tx.value || "0");
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: tx.to, data: tx.data, value: `0x${value.toString(16)}` }],
  });
  if (typeof hash !== "string") throw new Error("The wallet did not return a transaction.");
  return hash;
}

export function PersonSend({ startPlatform = "venmo", startPayee = "" }: { startPlatform?: string; startPayee?: string }) {
  const [apps, setApps] = useState<App[]>([]);
  const [more, setMore] = useState(false);
  const [platform, setPlatform] = useState(startPlatform);
  const [currency, setCurrency] = useState("USD");
  const [usd, setUsd] = useState("20");
  const [payee, setPayee] = useState(startPayee);
  const [receive, setReceive] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [hashes, setHashes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void personApps()
      .then((row) => setApps(row.apps))
      .catch(() => setApps([]));
  }, []);

  const shown = apps.filter((row) => more || FIRST.includes(row.id));
  const current = apps.find((row) => row.id === platform);

  function pick(row: App) {
    setPlatform(row.id);
    setCurrency(row.currencies.includes(currency) ? currency : row.currencies[0] || "USD");
    setReceive("");
    setPlan(null);
    setHashes([]);
  }

  async function quote() {
    const n = Number(usd);
    setBusy(true);
    setPlan(null);
    setHashes([]);
    try {
      const row = await personQuote({ data: { platform, currency, usd: n } });
      setReceive(`They get about ${row.receive.toFixed(2)} ${row.currency}. The rate locks when a buyer takes the send.${row.stale ? " The rate is stale." : ""}`);
    } catch (error) {
      setReceive("");
      toast.error(error instanceof Error ? error.message : "No quote.");
    } finally {
      setBusy(false);
    }
  }

  async function fund() {
    const n = Number(usd);
    if (payee.trim().length < 2) {
      toast.error("Enter their handle.");
      return;
    }
    setBusy(true);
    setHashes([]);
    try {
      const built = await personPlan({ data: { platform, currency, usd: n, payee: payee.trim() } });
      setPlan(built);
      const accounts = (await wallet().request({ method: "eth_requestAccounts" })) as string[];
      const from = accounts[0];
      if (!from) throw new Error("The wallet did not give an address.");
      const done: string[] = [];
      for (const tx of built.txs) {
        done.push(await sendOnBase(from, tx));
      }
      setHashes(done);
      toast.success("The USDC is in escrow. They do not need a wallet.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was signed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Pay a person</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight">They never open a wallet.</h2>
      <p className="mt-1 text-sm text-white/55">You put Base USDC in escrow. A buyer pays their Venmo, Cash App, Revolut, or the other app. Tell them not to refund it. Senda does not hold the dollars and cannot see that payment.</p>
      <label className="mt-4 block text-xs text-white/45">Dollars</label>
      <input value={usd} onChange={(event) => setUsd(event.target.value)} inputMode="decimal" className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-lg outline-none" />
      <label className="mt-3 block text-xs text-white/45">Their handle</label>
      <input value={payee} onChange={(event) => setPayee(event.target.value)} placeholder={current?.hint || "Their handle"} className="mt-1 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
      <div className="mt-3 flex flex-wrap gap-2">
        {shown.map((row) => (
          <button key={row.id} type="button" onClick={() => pick(row)} className={`h-9 rounded-full px-3 text-sm ${platform === row.id ? "bg-white text-black" : "bg-white/10"}`}>
            {label(row.id)}
          </button>
        ))}
        <button type="button" onClick={() => setMore((v) => !v)} className="h-9 rounded-full border border-white/15 px-3 text-sm text-white/70">
          {more ? "Fewer" : "More apps"}
        </button>
      </div>
      {current && current.currencies.length > 1 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {current.currencies.map((ccy) => (
            <button key={ccy} type="button" onClick={() => setCurrency(ccy)} className={`h-8 rounded-full px-2 text-xs ${currency === ccy ? "bg-white text-black" : "bg-white/10"}`}>
              {ccy}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={() => void quote()} className="h-11 rounded-full border border-white/15 px-4 text-sm">Quote</button>
        <button type="button" disabled={busy} onClick={() => void fund()} className="h-11 rounded-full bg-[#d7e36a] px-4 text-sm font-semibold text-black disabled:opacity-40">
          {busy ? "Waiting on the wallet" : "Pay them"}
        </button>
      </div>
      {receive ? <p className="mt-3 text-sm text-white/70">{receive}</p> : null}
      {plan ? (
        <ol className="mt-3 space-y-1 text-xs text-white/50">
          {plan.steps.map((step) => (
            <li key={step.kind}>{step.description}</li>
          ))}
        </ol>
      ) : null}
      {hashes.length ? (
        <div className="mt-3 space-y-1">
          {hashes.map((hash) => (
            <p key={hash} className="break-all font-mono text-[11px] text-white/70">{hash}</p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
