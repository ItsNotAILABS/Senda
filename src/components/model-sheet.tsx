import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link } from "@tanstack/react-router";
import { modelLabel, readModel, LOCAL_MODELS, SENDA_MODELS, writeModel, type LocalModelId, type ModelLane, type SendaModelId } from "@/lib/model-lane";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { grantCard, grantSol, grantUsdc, quoteSol, readAccess, type GrokReceipt } from "@/lib/grok-meter";
import { readHolds } from "@/lib/holds";
import { SENDA_SOL, SENDA_USDC } from "@/lib/senda-receive";
import { waitingChains } from "@/lib/senda-chains";
import { paySol, payUsdc } from "@/lib/solana-pay";
import { solForUsd } from "@/lib/sol-cover";
import { stripePublishable } from "@/lib/stripe-pub";
import { useWalletCtx } from "@/lib/wallet-context";

const short = (value: string) => (value.length > 12 ? `${value.slice(0, 4)}…${value.slice(-4)}` : value);

export function ModelSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [lane, setLane] = useState<ModelLane>({ provider: "senda", model: "grok-4.5" });
  const [base, setBase] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [priv, setPriv] = useState(true);
  const [left, setLeft] = useState<number | null>(null);
  const [spent, setSpent] = useState(0);
  const [receipts, setReceipts] = useState<GrokReceipt[]>([]);
  const [paidFrom, setPaidFrom] = useState<string[]>([]);
  const [cardSecret, setCardSecret] = useState("");
  const [cardId, setCardId] = useState("");
  const user = useCurrentUserState();
  const [busy, setBusy] = useState(false);
  const [localLine, setLocalLine] = useState("");

  useEffect(() => {
    const sync = () => {
      const next = readModel();
      setLane(next);
      if (next.provider === "own") {
        setBase(next.base || "https://api.openai.com/v1");
        setModel(next.model);
        setKey(next.key);
        setPriv(next.private);
      }
    };
    sync();
    window.addEventListener("senda-model", sync);
    const onLocal = (event: Event) => setLocalLine((event as CustomEvent<string>).detail || "");
    window.addEventListener("senda-local", onLocal);
    if (user.user) {
      void readAccess().then((row) => {
        setLeft(Math.max(0, row.boughtCents - row.spentCents) / 100);
        setSpent(row.spentCents / 100);
        setReceipts(row.receipts);
      }).catch(() => setLeft(null));
      void readHolds().then((row) => setPaidFrom(row.wallets)).catch(() => setPaidFrom([]));
    } else {
      setLeft(null);
      setPaidFrom([]);
    }
    return () => {
      window.removeEventListener("senda-model", sync);
      window.removeEventListener("senda-local", onLocal);
    };
  }, [user.user?.id]);

  useEffect(() => {
    const stripeWindow = window as Window & {
      Stripe?: (key: string) => {
        initCheckoutFormSdk: (opts: { clientSecret: Promise<string>; appearance: { theme: string } }) => {
          createForm: (opts: { layout: "expanded" }) => {
            mount: (selector: string) => void;
            on: (event: "confirm", handler: (event: unknown) => void) => void;
          };
          loadActions: () => Promise<{ type: string; actions?: { confirm: (opts: { formConfirmEvent: unknown }) => Promise<void> } }>;
        };
      };
    };
    if (!cardSecret || !cardId || !stripeWindow.Stripe) return;
    const node = document.getElementById("grok-card");
    if (!node) return;
    node.replaceChildren();
    const checkout = stripeWindow.Stripe(stripePublishable()).initCheckoutFormSdk({
      clientSecret: Promise.resolve(cardSecret),
      appearance: { theme: "night" },
    });
    const form = checkout.createForm({ layout: "expanded" });
    form.mount("#grok-card");
    let live = true;
    void checkout.loadActions().then(async (loaded) => {
      if (!live || !loaded.actions) return;
      form.on("confirm", async (event) => {
        try {
          await loaded.actions!.confirm({ formConfirmEvent: event });
          const res = await fetch(`/api/checkout-status?id=${encodeURIComponent(cardId)}`);
          const json = (await res.json()) as { paid?: boolean; error?: string };
          if (!json.paid) throw new Error(json.error || "Stripe has not marked that card paid.");
          const saved = await grantCard({ data: { session: cardId } });
          const row = await readAccess();
          setLeft(saved.leftCents / 100);
          setSpent(row.spentCents / 100);
          setReceipts(row.receipts);
          toast.success(saved.applied ? `$${(saved.receivedCents / 100).toFixed(2)} is in Senda's Stripe. This account can use that amount.` : "That card is already on the account.");
        } catch (error) {
          toast.error(error instanceof Error ? error.message : "The card did not land.");
        }
      });
    });
    return () => {
      live = false;
    };
  }, [cardSecret, cardId]);

  if (!open) return null;

  async function paidAccount(): Promise<boolean> {
    try {
      const { readAccess } = await import("@/lib/grok-meter");
      const row = await readAccess();
      return row.boughtCents > 0;
    } catch {
      return false;
    }
  }

  async function pickLocal(id: LocalModelId) {
    if (!(await paidAccount())) {
      toast.error("A model on this phone is on a paid account. Brief still answers.");
      return;
    }
    const next: ModelLane = { provider: "local", model: id };
    writeModel(next);
    setLane(next);
    const where = window.matchMedia("(max-width: 800px)").matches ? "this phone" : "this computer";
    toast.success(`Local model selected. The first message downloads it on ${where}.`);
  }

  function pickSenda(id: SendaModelId) {
    const next: ModelLane = { provider: "senda", model: id };
    writeModel(next);
    setLane(next);
    toast.success(`${modelLabel(next)} is on. You can talk.`);
  }

  async function saveOwn() {
    if (!(await paidAccount())) {
      toast.error("A key you bring is on a paid account. Brief still answers.");
      return;
    }
    const next: ModelLane = { provider: "own", base: base.trim(), model: model.trim(), key: key.trim(), private: priv };
    if (!next.base.startsWith("https://")) {
      toast.error("The address has to be https.");
      return;
    }
    if (!next.model || !next.key) {
      toast.error("Name the model and paste the key.");
      return;
    }
    writeModel(next);
    setLane(next);
    toast.success("Your model is connected. Senda does not bill those turns.");
  }

  async function payAccess(usd: number) {
    if (!user.user) {
      toast.error("Sign in. The desk model sits on the account.");
      return;
    }
    if (!owner) {
      toast.error("Connect Phantom. It sends the USDC.");
      return;
    }
    setBusy(true);
    try {
      const paid = await payUsdc({ owner, to: SENDA_USDC, usd, memo: "Senda model" });
      const saved = await grantUsdc({ data: { signature: paid.signature, wallet: owner } });
      const row = await readAccess();
      setLeft(saved.leftCents / 100);
      setSpent(row.spentCents / 100);
      setReceipts(row.receipts);
      const held = await readHolds().catch(() => null);
      if (held) setPaidFrom(held.wallets);
      toast.success(saved.applied ? `$${(saved.receivedCents / 100).toFixed(2)} USDC is in Account 2 cash. This account can use that amount.` : "That payment is already on the account.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The USDC did not land.");
    } finally {
      setBusy(false);
    }
  }

  async function paySolAccess(usd: number) {
    if (!user.user) {
      toast.error("Sign in. The desk model sits on the account.");
      return;
    }
    if (!owner) {
      toast.error("Connect Phantom. It sends the SOL.");
      return;
    }
    setBusy(true);
    try {
      const quote = await quoteSol();
      const sol = solForUsd(usd, quote.usd);
      if (!(sol > 0)) throw new Error("SOL price did not load. Pay with USDC.");
      const signature = await paySol({ owner, to: SENDA_SOL, sol });
      const saved = await grantSol({ data: { signature, wallet: owner, usd } });
      const row = await readAccess();
      setLeft(saved.leftCents / 100);
      setSpent(row.spentCents / 100);
      setReceipts(row.receipts);
      const held = await readHolds().catch(() => null);
      if (held) setPaidFrom(held.wallets);
      toast.success(saved.applied ? `$${usd.toFixed(2)} of SOL is in the Solana address. This account can use that amount.` : "That payment is already on the account.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The SOL did not land.");
    } finally {
      setBusy(false);
    }
  }

  async function buyCredit(usd: number) {
    if (!user.user) {
      toast.error("Sign in. The card pays Senda and opens the desk model on the account.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usd, name: "Desk model credit", desk: "model", wallet: owner }),
      });
      const body = (await res.json()) as { client_secret?: string; id?: string; error?: string };
      if (!res.ok || !body.client_secret || !body.id) throw new Error(body.error || "The card form did not open.");
      setCardId(body.id);
      setCardSecret(body.client_secret);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The card page did not open.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#101210] text-[#e7e2d6]">
      <div className="mx-auto max-w-lg px-4 py-5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Models</p>
          <button type="button" onClick={onClose} className="h-10 rounded-full border border-white/15 px-4 text-sm">Close</button>
        </div>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight text-white">Who answers</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">Senda's model is on now. You can talk. You still sign. A key you paste is not billed by Senda.</p>
        <p className="mt-3 font-mono text-sm text-[#d6ff4a]">{modelLabel(lane)} is connected.</p>
        <ul className="mt-4 space-y-2">
          {SENDA_MODELS.map((row) => {
            const on = lane.provider === "senda" && lane.model === row.id;
            return (
              <li key={row.id}>
                <button type="button" onClick={() => pickSenda(row.id)} className={`w-full rounded-[22px] border px-4 py-3 text-left ${on ? "border-[#d6ff4a] bg-[#d6ff4a]/10" : "border-white/10"}`}>
                  <span className="flex items-baseline justify-between gap-3">
                  <span className="text-base font-semibold text-white">Senda · {row.name}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-white/50">{row.line}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">On this device</p>
        <p className="mt-1 text-xs leading-relaxed text-white/45">Senda is first. These sit under it. The two small Smol sizes stay. Qwen, Qwen Coder, Qwen3, and Llama are the ones that can hold a sentence. Before any of them speak, Senda's desk is loaded: Solana, the book, a queue, a USDC send, and a claim. The weights are not retrained. The rules are.</p>
        <ul className="mt-3 space-y-2">
          {LOCAL_MODELS.map((row) => {
            const on = lane.provider === "local" && lane.model === row.id;
            const where = row.fit === "computer" ? "Download on a computer" : "Download on this phone";
            return (
              <li key={row.id}>
                <button type="button" onClick={() => pickLocal(row.id)} className={`w-full rounded-[22px] border px-4 py-3 text-left ${on ? "border-[#d6ff4a] bg-[#d6ff4a]/10" : "border-white/10"}`}>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="text-base font-semibold text-white">{row.name}</span>
                    <span className="text-[11px] text-[#c6a36a]">{where}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-white/50">{row.line}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {localLine ? <p className="mt-2 text-xs text-[#d6ff4a]">{localLine}</p> : null}
        <form
          className="mt-4 rounded-[22px] border border-white/10 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            saveOwn();
          }}
        >
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Bring your own</p>
          <p className="mt-1 text-xs leading-relaxed text-white/45">Any OpenAI-style endpoint. The key stays on this phone and goes out only with the message.</p>
          <input value={base} onChange={(event) => setBase(event.target.value)} placeholder="https://api.openai.com/v1" className="mt-3 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="Model name" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 text-sm outline-none" />
          <input value={key} onChange={(event) => setKey(event.target.value)} placeholder="API key" type="password" autoComplete="off" className="mt-2 h-11 w-full rounded-2xl border border-white/10 bg-black/30 px-3 font-mono text-xs outline-none" />
          <button type="button" onClick={() => setPriv((on) => !on)} className={`mt-3 flex w-full items-center justify-between rounded-2xl border px-3 py-3 text-left ${priv ? "border-[#d6ff4a]/50" : "border-white/10"}`}>
            <span>
              <span className="block text-sm font-semibold text-white">{priv ? "Private" : "Relayed"}</span>
              <span className="mt-1 block text-xs leading-relaxed text-white/45">{priv ? "The key and the words go from this browser to that address. Senda does not see them. It cannot queue a trade." : "Senda relays the key for this turn and can queue. The key is not saved on the server."}</span>
            </span>
          </button>
          <button type="submit" className="mt-3 h-11 w-full rounded-full bg-white text-sm font-semibold text-black">Connect this model</button>
        </form>
        <div className="mt-4 rounded-[22px] border border-[#c6a36a]/40 bg-[#16140f] p-4">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">This account</p>
          <p className="mt-2 font-mono text-4xl text-white">{left == null ? "—" : `$${left.toFixed(2)}`}</p>
          <p className="mt-1 text-xs text-white/45">{user.user ? (user.user.primaryEmail || user.user.displayName || "Signed in") : "Not signed in"}</p>
          {paidFrom.length ? <p className="mt-1 break-all font-mono text-[11px] text-white/45">This login paid from {paidFrom.map((row) => short(row)).join(" · ")}. Another login does not have it.</p> : null}
          <p className="mt-2 text-xs leading-relaxed text-white/55">USDC lands in Account 2 cash. A card stays in Stripe. The same amount is what this account can spend on the desk model. Spending it does not move the cash again.{spent > 0 ? ` Used $${spent.toFixed(2)}.` : ""}</p>
          {!user.user ? <Link to="/login" className="mt-3 flex h-11 items-center justify-center rounded-full bg-white text-sm font-semibold text-black">Sign in</Link> : null}
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">USDC</p>
          <p className="mt-1 text-xs leading-relaxed text-white/55">Phantom sends the full amount. No cut. No card. No Stripe. The payment opens the desk model on this account.</p>
          <p className="mt-1 break-all font-mono text-[11px] text-white/70">{SENDA_USDC}</p>
          <div className="mt-3 flex gap-2">
            {[5, 10, 20].map((usd) => (
              <button key={`usdc-${usd}`} type="button" disabled={busy} onClick={() => void payAccess(usd)} className="h-11 flex-1 rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
                USDC ${usd}
              </button>
            ))}
          </div>
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">SOL</p>
          <p className="mt-1 text-xs leading-relaxed text-white/55">Same dollars, paid in SOL. The price is read when you tap. It opens this login only after that address received it.</p>
          <p className="mt-1 break-all font-mono text-[11px] text-white/70">{SENDA_SOL}</p>
          <div className="mt-3 flex gap-2">
            {[5, 10, 20].map((usd) => (
              <button key={`sol-${usd}`} type="button" disabled={busy} onClick={() => void paySolAccess(usd)} className="h-11 flex-1 rounded-full border border-white/20 text-sm font-semibold text-white disabled:opacity-40">
                SOL ${usd}
              </button>
            ))}
          </div>
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Other chains</p>
          <p className="mt-1 text-xs leading-relaxed text-white/55">These stay closed until the full address is pasted. The receive screen cut them off, so nothing can be sent there.</p>
          <p className="mt-1 text-xs text-white/45">{waitingChains().map((row) => row.name).join(" · ")}</p>
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Card</p>
          <p className="mt-1 text-xs leading-relaxed text-white/55">A separate door. The publishable key opens Senda’s card form on this page. Dollars go to Senda. It does not send USDC.</p>
          <div className="mt-3 flex gap-2">
            {[5, 10, 20].map((usd) => (
              <button key={usd} type="button" disabled={busy} onClick={() => void buyCredit(usd)} className="h-11 flex-1 rounded-full border border-[#c6a36a] text-sm font-semibold text-[#e7e2d6] disabled:opacity-40">
                Card ${usd}
              </button>
            ))}
          </div>
          <div id="grok-card" className="mt-3 min-h-0" />
          {receipts.length ? (
            <ul className="mt-4 space-y-2">
              {receipts.map((row) => (
                <li key={row.id} className="rounded-2xl border border-white/10 px-3 py-2">
                  <p className="text-sm text-white">${(row.receivedCents / 100).toFixed(2)} {row.rail === "card" ? "card" : "USDC"}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/45">
                    {row.rail === "card" ? "Stripe kept it." : `Account 2 cash kept it${row.destination ? ` · ${short(row.destination)}` : ""}.`}
                    {row.payer ? ` Paid by ${short(row.payer)}.` : ""} This account opened the same amount.
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}
