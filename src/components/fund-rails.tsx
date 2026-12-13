import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { flexaReady, helioCharge, moonpayBuy } from "@/lib/onramps";
import { robinhoodBuyingPowerUrl } from "@/lib/robinhood";
import { stripeOnramp } from "@/lib/stripe-onramp";
import { stripePublishable } from "@/lib/stripe-pub";
import { listHolds } from "@/lib/hold-contract";
import { shortPk } from "@/lib/senda-keys";
import { ensureSpendNest, listCofferWallets, type CofferListed } from "@/lib/coffer";
import { paySol, payUsdc } from "@/lib/solana-pay";
import { connectPhantom } from "@/lib/phantom";
import { purse } from "@/lib/solana-native";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const PK = "senda.moonpay.pk";

function loadOnrampScript(): Promise<void> {
  const ready = (window as unknown as { StripeOnramp?: unknown }).StripeOnramp;
  if (ready) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://crypto-js.stripe.com/crypto-onramp-outer.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Stripe’s onramp script did not load."));
    document.head.appendChild(script);
  });
}

function mountOnramp(publishableKey: string, clientSecret: string) {
  const ctor = (window as unknown as { StripeOnramp?: (key: string) => { createSession: (opts: { clientSecret: string }) => { mount: (selector: string) => void } } }).StripeOnramp;
  if (!ctor) throw new Error("Stripe’s onramp script did not load.");
  const node = document.getElementById("stripe-onramp");
  if (node) node.replaceChildren();
  ctor(publishableKey).createSession({ clientSecret }).mount("#stripe-onramp");
}

function https(raw: string, hosts: string[]): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return null;
    if (!hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Cash, card, and a Solana send into the address you pick. A Coffer wallet is one of those addresses. */
export function FundRails() {
  const wallet = useWallet();
  const phantom = wallet.w.links.find((l) => l.kind === "phantom" || l.kind === "solana");
  const mask = wallet.w.links.find((l) => l.kind === "evm");
  const [holds, setHolds] = useState(() => (typeof window === "undefined" ? [] : listHolds()));
  const [coffer, setCoffer] = useState<CofferListed[]>([]);
  const [dest, setDest] = useState("");
  const [pk, setPk] = useState("");
  const [paylink, setPaylink] = useState("");
  const [helioUrl, setHelioUrl] = useState("");
  const [flexaUrl, setFlexaUrl] = useState("");
  const [flexa, setFlexa] = useState(false);
  const [rampUsd, setRampUsd] = useState("25");
  const [rampSol, setRampSol] = useState("0.05");
  const [held, setHeld] = useState<{ sol: number; usdc: number } | null>(null);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    try {
      setPk(localStorage.getItem(PK) || "");
    } catch {
      /* private */
    }
    void flexaReady().then((row) => setFlexa(row.ready)).catch(() => setFlexa(false));
    void ensureSpendNest({ data: { network: "mainnet-beta" } })
      .catch(() => undefined)
      .then(() => listCofferWallets())
      .then((rows) => {
        const mine = rows.filter((row) => row.label.startsWith("Senda ") && row.network === "mainnet-beta");
        setCoffer(mine);
        const trade = mine.find((row) => row.label === "Senda trading");
        const neo = mine.find((row) => row.label === "Senda neobank");
        setDest((cur) => cur || trade?.address || neo?.address || "");
      })
      .catch(() => setCoffer([]));
  }, []);

  const chosen = dest || phantom?.address || holds[0]?.id || "";
  const onBase = chosen.startsWith("0x");
  const currency = onBase ? "usdc_base" : "usdc_sol";

  useEffect(() => {
    if (!chosen || onBase) {
      setHeld(null);
      return;
    }
    let live = true;
    void purse({ data: { address: chosen } })
      .then((row) => {
        if (live) setHeld(row);
      })
      .catch(() => {
        if (live) setHeld(null);
      });
    return () => {
      live = false;
    };
  }, [chosen, onBase]);

  async function moonpay() {
    if (!chosen) {
      toast.error("Pick a wallet first.");
      return;
    }
    setBusy("moon");
    try {
      const got = await moonpayBuy({ data: { address: chosen, currency } });
      if (got.ok) {
        window.open(got.url, "_blank", "noopener");
        toast.success(got.locked ? "MoonPay has this address." : "MoonPay is open. Paste the address. Locking it needs the secret.");
        return;
      }
      const key = pk.trim();
      if (!key.startsWith("pk_")) throw new Error(got.error);
      const url = `https://buy.moonpay.com?apiKey=${encodeURIComponent(key)}&currencyCode=${currency}&baseCurrencyCode=usd`;
      window.open(url, "_blank", "noopener");
      toast.message("MoonPay is open. Paste the address. A secret on the server locks it.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "MoonPay did not open.");
    } finally {
      setBusy("");
    }
  }

  async function helio() {
    const pasted = https(helioUrl, ["hel.io"]);
    if (pasted) {
      window.open(pasted, "_blank", "noopener");
      return;
    }
    if (!paylink.trim()) {
      toast.error("Paste a Helio pay link, or the pay link id from their dashboard.");
      return;
    }
    setBusy("helio");
    try {
      const got = await helioCharge({ data: { paymentRequestId: paylink.trim(), amount: Number(rampUsd || 25).toFixed(2) } });
      if (!got.ok) throw new Error(got.error);
      window.open(got.url, "_blank", "noopener");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Helio did not open.");
    } finally {
      setBusy("");
    }
  }

  function flexaOpen() {
    const url = https(flexaUrl, ["flexa.co", "flexa.network"]);
    if (!url) {
      toast.error("Paste the payment page Flexa returned. Their docs do not publish the path that creates it.");
      return;
    }
    window.open(url, "_blank", "noopener");
  }

  async function fromSolana() {
    const dollars = Math.max(1, Number(rampUsd) || 25);
    if (!chosen || onBase) {
      toast.error("Pick a Coffer address on Solana.");
      return;
    }
    setBusy("sol");
    try {
      const owner = phantom?.address || (await connectPhantom());
      if (owner === chosen) throw new Error("Pick the Coffer wallet that should receive the USDC.");
      const sent = await payUsdc({ owner, to: chosen, usd: dollars, memo: "coffer fund" });
      const again = await purse({ data: { address: chosen } }).catch(() => null);
      if (again) setHeld(again);
      toast.success(`USDC is on its way to that wallet. ${sent.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The Solana wallet did not send.");
    } finally {
      setBusy("");
    }
  }

  async function fromSol() {
    const amount = Number(rampSol);
    if (!(amount > 0) || !chosen || onBase) {
      toast.error("Pick a Solana address and an amount of SOL.");
      return;
    }
    setBusy("lamports");
    try {
      const owner = phantom?.address || (await connectPhantom());
      if (owner === chosen) throw new Error("Pick the Coffer wallet that should receive the SOL.");
      const signature = await paySol({ owner, to: chosen, sol: amount });
      const again = await purse({ data: { address: chosen } }).catch(() => null);
      if (again) setHeld(again);
      toast.success(`SOL is on its way. ${signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The Solana wallet did not send.");
    } finally {
      setBusy("");
    }
  }

  function robinhood() {
    if (!chosen || onBase) {
      toast.error(onBase ? "Robinhood on this desk sends Solana USDC. Pick a Solana address." : "Pick a wallet. That address receives the USDC.");
      return;
    }
    const n = Math.max(1, Math.round(Number(rampUsd) || 25));
    window.open(robinhoodBuyingPowerUrl({ wallet: chosen, usd: n, origin: window.location.origin }), "_blank", "noopener,noreferrer");
  }

  async function debit() {
    if (!chosen) {
      toast.error("Pick a wallet. That address is what the payment is for.");
      return;
    }
    setBusy("debit");
    try {
      const res = await fetch("/api/fund-checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usd: Math.max(1, Number(rampUsd) || 25), method: "debit", receive: onBase ? "USDC" : "USDC", wallet: chosen }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) throw new Error(json.error || "The debit page did not open.");
      window.location.assign(json.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The debit page did not open.");
    } finally {
      setBusy("");
    }
  }

  async function stripe() {
    if (!chosen || onBase) {
      toast.error(onBase ? "This Stripe buy is Solana USDC. Pick a Solana address." : "Pick a wallet. That address receives the USDC.");
      return;
    }
    setBusy("stripe");
    try {
      const got = await stripeOnramp({ data: { address: chosen, usd: Math.max(1, Number(rampUsd) || 25) } });
      if (!got.ok) throw new Error(got.error);
      const publishableKey = stripePublishable();
      if (got.clientSecret && publishableKey) {
        await loadOnrampScript();
        mountOnramp(publishableKey, got.clientSecret);
        toast.success("Stripe’s onramp is on this page. The publishable key mounted it.");
        return;
      }
      if (got.url) {
        window.open(got.url, "_blank", "noopener");
        return;
      }
      throw new Error("Stripe did not return a checkout.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Stripe did not open.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-4">
      <p className="text-[11px] tracking-[0.16em] text-accent uppercase">Fund the wallet</p>
      <h2 className="mt-1 text-xl font-semibold">Cash lands on the wallet you pick.</h2>
      <p className="mt-2 text-sm text-muted">Stripe, MoonPay, Robinhood, and the Solana wallet already connected. The address you pick is where it arrives. Trading is the default. Mainnet USDC does not show up on a devnet balance.</p>
      <div className="mt-3 flex gap-1 overflow-x-auto">
        {coffer.map((row) => (
          <button key={row.id} type="button" onClick={() => setDest(row.address)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${chosen === row.address ? "bg-white text-black" : "bg-white/10"}`}>{row.label.replace(/^Senda /, "")}</button>
        ))}
        {phantom ? <button type="button" onClick={() => setDest(phantom.address)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${chosen === phantom.address ? "bg-white text-black" : "bg-white/10"}`}>Phantom</button> : null}
        {mask ? <button type="button" onClick={() => setDest(mask.address)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${chosen === mask.address ? "bg-white text-black" : "bg-white/10"}`}>MetaMask</button> : null}
        {holds.map((hold) => (
          <button key={hold.id} type="button" onClick={() => setDest(hold.id)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${chosen === hold.id ? "bg-white text-black" : "bg-white/10"}`}>{hold.name}</button>
        ))}
      </div>
      <p className="mt-2 font-mono text-sm text-white/80">{chosen ? `${onBase ? "Base USDC" : "Solana"} · ${shortPk(chosen)}` : "No wallet picked."}</p>
      {held && !onBase ? <p className="mt-1 font-mono text-xs text-white/55">Mainnet on this address · {held.usdc.toFixed(2)} USDC · {held.sol.toFixed(4)} SOL</p> : null}
      {chosen ? (
        <button type="button" onClick={() => void navigator.clipboard.writeText(chosen)} className="mt-2 min-h-9 rounded-full border border-white/15 px-3 text-xs font-semibold">Copy the address</button>
      ) : null}
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <article className="rounded-2xl border border-white/10 p-3">
          <p className="text-sm font-semibold">MoonPay</p>
          <p className="mt-1 text-xs text-muted">Buys USDC on Solana. The publishable key can live on the server. Pasting a pk_ key opens it too. The address is locked into the page only when the secret is set.</p>
          <input value={pk} onChange={(e) => setPk(e.target.value.trim())} onBlur={() => localStorage.setItem(PK, pk.trim())} placeholder="pk_live_… if it is not on the server" spellCheck={false} className="mt-2 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-xs" />
          <button type="button" disabled={busy !== ""} onClick={() => void moonpay()} className="mt-2 min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">{busy === "moon" ? "Opening" : "Buy USDC"}</button>
        </article>
        <article className="rounded-2xl border border-white/10 p-3">
          <p className="text-sm font-semibold">Helio</p>
          <p className="mt-1 text-xs text-muted">A pay link they already gave you opens now. Creating a charge calls api.hel.io once both keys are on the server.</p>
          <input value={helioUrl} onChange={(e) => setHelioUrl(e.target.value)} placeholder="https://app.hel.io/…" spellCheck={false} className="mt-2 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-xs" />
          <input value={paylink} onChange={(e) => setPaylink(e.target.value.trim())} placeholder="Pay link id" spellCheck={false} className="mt-2 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-xs" />
          <button type="button" disabled={busy !== ""} onClick={() => void helio()} className="mt-2 min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">{busy === "helio" ? "Opening" : "Open Helio"}</button>
        </article>
        <article className="rounded-2xl border border-white/10 p-3">
          <p className="text-sm font-semibold">Flexa</p>
          <p className="mt-1 text-xs text-muted">{flexa ? "A Flexa key is on the server." : "No Flexa key on the server."} Their docs describe a payment page and do not publish the path that creates it. Paste the page they return.</p>
          <input value={flexaUrl} onChange={(e) => setFlexaUrl(e.target.value)} placeholder="https://….flexa.co/…" spellCheck={false} className="mt-2 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-xs" />
          <button type="button" onClick={flexaOpen} className="mt-2 min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black">Open the Flexa page</button>
        </article>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-muted">
          Dollars
          <input value={rampUsd} onChange={(e) => setRampUsd(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
        </label>
        <label className="text-xs text-muted">
          SOL from the connected wallet
          <input value={rampSol} onChange={(e) => setRampSol(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className="mt-1 min-h-10 w-full rounded-xl border border-white/10 bg-black/30 px-3 font-mono text-sm" />
        </label>
        <article className="rounded-2xl border border-white/10 p-3">
          <p className="text-sm font-semibold">Stripe</p>
          <p className="mt-1 text-xs text-muted">
            The live publishable key mounts Stripe’s onramp on this page. The secret key creates the session. The card buys USDC and Stripe delivers it to the address above. The same Stripe account can also sell Grok credit from Models. That charge stays on this phone and does not send USDC.
          </p>
          <div id="stripe-onramp" className="mt-2 min-h-4" />
          <button type="button" disabled={busy !== ""} onClick={() => void stripe()} className="mt-2 min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">{busy === "stripe" ? "Opening" : "Buy with a card"}</button>
          <button type="button" disabled={busy !== ""} onClick={() => void debit()} className="mt-2 ml-2 min-h-10 rounded-full border border-white/20 px-3 text-xs font-semibold disabled:opacity-40">{busy === "debit" ? "Opening" : "Debit card"}</button>
        </article>
        <article className="rounded-2xl border border-white/10 p-3">
          <p className="text-sm font-semibold">From Solana</p>
          <p className="mt-1 text-xs text-muted">The wallet already connected sends mainnet USDC or SOL to the address above. Phantom signs. Senda does not keep the key.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy !== ""} onClick={() => void fromSolana()} className="min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">{busy === "sol" ? "Signing" : "Send USDC"}</button>
            <button type="button" disabled={busy !== ""} onClick={() => void fromSol()} className="min-h-10 rounded-full border border-white/15 px-3 text-xs font-semibold disabled:opacity-40">{busy === "lamports" ? "Signing" : "Send SOL"}</button>
          </div>
        </article>
        <article className="rounded-2xl border border-white/10 p-3 sm:col-span-2">
          <p className="text-sm font-semibold">Robinhood</p>
          <p className="mt-1 text-xs text-muted">Buying power becomes USDC on Solana, sent to the address above. Robinhood does the buy. Senda does not.</p>
          <button type="button" onClick={robinhood} className="mt-2 min-h-10 rounded-full bg-white px-3 text-xs font-semibold text-black">Open Robinhood</button>
        </article>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <Link to="/payments/usdc" className="rounded-full bg-white/10 px-3 py-2 font-semibold">Cash out USDC</Link>
        <Link to="/agents" className="rounded-full bg-white/10 px-3 py-2 font-semibold">The agent trades from a funded wallet</Link>
        <Link to="/invest" search={{ desk: "prog" }} className="rounded-full bg-white/10 px-3 py-2 font-semibold">Jito, Meteora, a perp</Link>
      </div>
    </section>
  );
}
