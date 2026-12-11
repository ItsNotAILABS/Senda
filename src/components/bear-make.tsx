import { useState } from "react";
import { toast } from "sonner";
import { BearerWidget } from "@/components/bearer-widget";
import { bearUsdc, bearerSol, cashBear, fundBear, makeBear, type Bear } from "@/lib/bear";
import { bearerLink, bearerToken, cleanLabel, type Carrier } from "@/lib/bear-link";
import { chainRpc, connectPhantom } from "@/lib/phantom";
import { explainPayment } from "@/lib/payment-error";

const TICKET = [0.01, 1, 5, 10, 20, 50] as const;

type Issued = {
  bear: Bear;
  label: string;
  carrier: Carrier;
  href: string;
  token: string;
  usd: number | null;
  sol: number | null;
  signature: string;
  state: "empty" | "checking" | "funded";
};

async function readHold(address: string): Promise<{ usd: number; sol: number }> {
  const [usd, sol] = await Promise.all([
    bearUsdc(address).catch(() => 0),
    bearerSol(address).catch(() => 0),
  ]);
  return { usd, sol };
}

async function landed(signature: string): Promise<boolean> {
  for (let i = 0; i < 8; i += 1) {
    const status = (await chainRpc("getSignatureStatuses", [[signature]]).catch(() => null)) as { value?: Array<{ err?: unknown; confirmationStatus?: string } | null> } | null;
    const row = status?.value?.[0];
    if (row?.err) return false;
    if (row?.confirmationStatus === "confirmed" || row?.confirmationStatus === "finalized") return true;
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
  }
  return false;
}

export function BearMake({ usd, locked = false }: { usd?: number; locked?: boolean }) {
  const [amount, setAmount] = useState(usd ? String(usd) : "0.01");
  const [label, setLabel] = useState("");
  const [carrier, setCarrier] = useState<Carrier>("qr");
  const [rows, setRows] = useState<Issued[]>([]);
  const [busy, setBusy] = useState("");

  function mint() {
    const next = makeBear();
    const note = cleanLabel(label);
    const link = `${window.location.origin}${bearerLink(next.secret, note)}`;
    const row: Issued = {
      bear: next,
      label: note,
      carrier,
      href: link,
      token: bearerToken(next.secret, note),
      usd: 0,
      sol: 0,
      signature: "",
      state: "empty",
    };
    setRows((list) => [row, ...list]);
    toast.success("Bearer made. It is empty until the USDC arrives.");
  }

  function patch(address: string, next: Partial<Issued>) {
    setRows((list) => list.map((row) => (row.bear.address === address ? { ...row, ...next } : row)));
  }

  async function refresh(address: string) {
    const held = await readHold(address);
    patch(address, { usd: held.usd, sol: held.sol, state: held.usd > 0 ? "funded" : "empty" });
    return held;
  }

  async function fund(row: Issued) {
    const n = locked && usd ? usd : Number(amount);
    if (!(n > 0)) {
      toast.error("Enter the USDC.");
      return;
    }
    setBusy(row.bear.address);
    patch(row.bear.address, { state: "checking" });
    try {
      const owner = await connectPhantom();
      const signature = await fundBear({ owner, bear: row.bear.address, usd: n });
      const ok = await landed(signature);
      const held = await refresh(row.bear.address);
      patch(row.bear.address, { signature, state: held.usd > 0 ? "funded" : "empty" });
      if (!ok || held.usd <= 0) {
        toast.error(ok ? "The signature confirmed, and this address still shows no USDC." : "The signature did not confirm. This address is still empty.");
        return;
      }
      toast.success(`$${held.usd.toFixed(2)} is in the code. ${signature.slice(0, 8)}…`);
    } catch (error) {
      patch(row.bear.address, { state: "empty" });
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  async function redeem(row: Issued) {
    setBusy(row.bear.address);
    try {
      const who = await connectPhantom();
      const signature = await cashBear({ secret: row.bear.secret, to: who });
      await refresh(row.bear.address);
      patch(row.bear.address, { signature, state: "empty" });
      toast.success(`Redeemed into the connected wallet. ${signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(explainPayment(error));
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-[28px] border border-white/10 p-4">
      {!locked ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {TICKET.map((n) => (
            <button key={n} type="button" onClick={() => setAmount(String(n))} className={`h-9 rounded-full px-3 text-sm ${amount === String(n) ? "bg-white text-black" : "bg-white/10"}`}>${n}</button>
          ))}
        </div>
      ) : null}
      <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">SENDAPrivate · Alpha</p>
      <h2 className="mt-1 font-display text-2xl tracking-tight">Issue a bearer</h2>
      <p className="mt-2 text-sm leading-relaxed text-white/55">Issuing makes the code. It does not move USDC. The code stays empty until Phantom signs, and this page then reads the address back. QR, link, and token are the same instrument. Leave the page and the only copy is the one you copied.</p>
      <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Private name, optional" className="mt-3 h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
      {locked ? <p className="mt-2 font-mono text-sm">${Number(usd || 0).toFixed(2)} from this store. The price is not written on the send.</p> : (
        <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" aria-label="USDC" className="mt-3 h-12 w-32 rounded-2xl border border-white/10 bg-black/30 px-3 font-mono outline-none" />
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {([["qr", "QR"], ["link", "Link"], ["token", "Token"]] as const).map(([id, name]) => (
          <button key={id} type="button" onClick={() => setCarrier(id)} className={`h-9 rounded-full px-3 text-sm ${carrier === id ? "bg-white text-black" : "bg-white/10"}`}>{name}</button>
        ))}
      </div>
      <button type="button" onClick={mint} className="mt-3 h-11 rounded-full bg-white px-4 text-sm font-semibold text-black">Issue the bearer</button>
      <ul className="mt-4 space-y-3">
        {rows.map((row) => (
          <li key={row.bear.address}>
            <BearerWidget
              row={{ address: row.bear.address, label: row.label, carrier: row.carrier, href: row.href, token: row.token, usd: row.usd, sol: row.sol, signature: row.signature, state: row.state }}
              busy={busy !== ""}
              onFund={() => void fund(row)}
              onRedeem={() => void redeem(row)}
              onRead={() => void refresh(row.bear.address).then((held) => toast.message(held.usd > 0 ? `$${held.usd.toFixed(2)} on this address.` : "This address is still empty."))}
              onDestroy={() => {
                if (row.usd && row.usd > 0) return;
                setRows((list) => list.filter((item) => item.bear.address !== row.bear.address));
                toast.message("Destroyed on this screen. If you did not copy it, that code is gone.");
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
