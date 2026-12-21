import { useEffect, useState, type ReactNode } from "react";
import ciceroCss from "@cicero-zcash/react/styles.css?raw";

const utilities = ciceroCss.slice(Math.max(0, ciceroCss.indexOf(".container{")));

type AccountHook = () => {
  isConnected: boolean;
  address: string | null;
  wallet: { name?: string } | null;
};

type CiceroHook = () => {
  sendPayment: (params: { recipient: string; amount: number | string; memo?: string }) => Promise<{ txId?: string; submitted?: boolean; rawUri?: string }>;
};

function viewingKey(address: string): boolean {
  const text = address.trim().toLowerCase();
  return text.startsWith("uview") || text.startsWith("zxviews");
}

function PayPanel({ useAccount, useCicero }: { useAccount: AccountHook; useCicero: CiceroHook }) {
  const { isConnected, address, wallet } = useAccount();
  const { sendPayment } = useCicero();
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const view = address ? viewingKey(address) : false;

  async function pay() {
    const recipient = to.trim();
    const n = Number(amount);
    if (!isConnected || !address) {
      setNote("Connect a Zcash wallet first. Senda does not have one.");
      return;
    }
    if (view) {
      setNote("A viewing key can look. It cannot pay.");
      return;
    }
    if (!(n > 0) || !recipient) {
      setNote("Enter the address and the amount.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const result = await sendPayment({ recipient, amount: n, memo: memo.trim() || undefined });
      if (result?.submitted) setNote(result.txId ? `The wallet submitted it. ${result.txId}` : "The wallet submitted it.");
      else if (result?.rawUri) setNote("The wallet has the payment code. Senda did not send it.");
      else setNote("The wallet did not send it.");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "The wallet did not send it.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xl">
      <p className="text-sm leading-relaxed text-white/70">
        {isConnected
          ? `${wallet?.name || "Zcash wallet"} is connected. The balance on the button is that wallet's. Senda does not hold the key.`
          : "Connect the Zcash wallet you already use. Senda does not hold a key."}
      </p>
      {view ? <p className="mt-2 text-sm text-white/55">A viewing key can look. It cannot pay.</p> : null}
      {isConnected && !view ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void pay();
          }}
        >
          <input value={to} onChange={(event) => setTo(event.target.value)} placeholder="Zcash address" autoComplete="off" className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm outline-none" />
          <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="Amount in ZEC" className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm outline-none" />
          <input value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="Memo, optional" className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm outline-none" />
          <button type="submit" disabled={busy} className="h-11 rounded-full bg-white px-4 text-sm font-semibold text-black disabled:opacity-40">
            {busy ? "Waiting on the wallet" : "Ask this wallet to pay"}
          </button>
        </form>
      ) : null}
      {note ? <p className="mt-2 text-sm text-white/60">{note}</p> : null}
    </div>
  );
}

/** Cicero connects a Zcash wallet in the browser. A payment asks that wallet. */
export function CiceroConnect() {
  const [node, setNode] = useState<ReactNode>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const style = document.createElement("style");
    style.dataset.cicero = "utilities";
    style.textContent = utilities;
    document.head.appendChild(style);
    let dead = false;
    import("@cicero-zcash/react")
      .then((mod) => {
        if (dead) return;
        const { CiceroProvider, CiceroConnectButton, useAccount, useCicero } = mod;
        setNode(
          <CiceroProvider initialNetwork="mainnet" appName="Senda" autoConnect={false}>
            <div className="space-y-4">
              <CiceroConnectButton label="Connect Zcash" variant="primary" size="md" showBalance showNetwork />
              <PayPanel useAccount={useAccount} useCicero={useCicero} />
            </div>
          </CiceroProvider>,
        );
      })
      .catch(() => {
        if (!dead) setFailed(true);
      });
    return () => {
      dead = true;
      style.remove();
    };
  }, []);

  if (failed) return <p className="text-sm text-white/55">Cicero did not load.</p>;
  if (!node) return <p className="text-sm text-white/45">The Zcash connector is loading.</p>;
  return <div>{node}</div>;
}
