import { useEffect, useState } from "react";
import { toast } from "sonner";
import { deskFeeAccount } from "@/lib/desk-fee";
import { markModelSettled, modelLabel, modelTab, readModel, LOCAL_MODELS, SENDA_MODELS, writeModel, type LocalModelId, type ModelLane, type SendaModelId } from "@/lib/model-lane";
import { payUsdc } from "@/lib/solana-pay";
import { useWalletCtx } from "@/lib/wallet-context";

const MIN_SETTLE = 0.25;

export function ModelSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const w = useWalletCtx();
  const owner = w.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const [lane, setLane] = useState<ModelLane>({ provider: "senda", model: "grok-4.5" });
  const [base, setBase] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("");
  const [key, setKey] = useState("");
  const [priv, setPriv] = useState(true);
  const [tab, setTab] = useState({ turns: 0, owed: 0, settled: 0, credit: 0 });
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
      setTab(modelTab());
    };
    sync();
    window.addEventListener("senda-model", sync);
    const onLocal = (event: Event) => setLocalLine((event as CustomEvent<string>).detail || "");
    window.addEventListener("senda-local", onLocal);
    return () => {
      window.removeEventListener("senda-model", sync);
      window.removeEventListener("senda-local", onLocal);
    };
  }, []);

  if (!open) return null;

  function pickLocal(id: LocalModelId) {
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

  function saveOwn() {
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

  async function buyCredit(usd: number) {
    setBusy(true);
    try {
      const res = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ usd, name: "Grok model credit", desk: "model" }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error || "Stripe did not open.");
      window.location.assign(body.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The card page did not open.");
      setBusy(false);
    }
  }

  async function settle() {
    const fee = deskFeeAccount();
    if (!fee) {
      toast.message("No fee wallet is set, so this tab is not collected. The model still answers.");
      return;
    }
    if (!owner) {
      toast.error("Connect a wallet. It pays the tab. The agent does not.");
      return;
    }
    if (tab.owed < MIN_SETTLE) {
      toast.message(`The tab is $${tab.owed.toFixed(2)}. It settles at $${MIN_SETTLE.toFixed(2)}.`);
      return;
    }
    setBusy(true);
    try {
      const paid = await payUsdc({ owner, to: fee, usd: tab.owed, memo: "Senda model tab" });
      markModelSettled(tab.owed);
      toast.success(`Settled $${tab.owed.toFixed(2)}. ${paid.signature.slice(0, 8)}…`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The tab was not paid.");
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
        <p className="mt-2 text-sm leading-relaxed text-white/55">Senda's Grok is on now. You can talk. You still sign. A key you paste is not billed by Senda.</p>
        <p className="mt-3 font-mono text-sm text-[#d6ff4a]">{modelLabel(lane)} is connected.</p>
        <ul className="mt-4 space-y-2">
          {SENDA_MODELS.map((row) => {
            const on = lane.provider === "senda" && lane.model === row.id;
            return (
              <li key={row.id}>
                <button type="button" onClick={() => pickSenda(row.id)} className={`w-full rounded-[22px] border px-4 py-3 text-left ${on ? "border-[#d6ff4a] bg-[#d6ff4a]/10" : "border-white/10"}`}>
                  <span className="flex items-baseline justify-between gap-3">
                  <span className="text-base font-semibold text-white">Grok · {row.name}</span>
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-white/50">{row.line}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">On this device</p>
        <p className="mt-1 text-xs leading-relaxed text-white/45">Grok is first. These sit under it. The two small Smol sizes stay. Qwen, Qwen Coder, Qwen3, and Llama are the ones that can hold a sentence. Before any of them speak, Senda's desk is loaded: Solana, the book, a queue, a USDC send, and a claim. The weights are not retrained. The rules are.</p>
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
          <p className="text-[11px] uppercase tracking-[0.16em] text-[#c6a36a]">Tab on this phone</p>
          <p className="mt-2 font-mono text-4xl text-white">${tab.owed.toFixed(2)}</p>
          <p className="mt-1 text-xs text-white/45">{tab.turns} Senda turn{tab.turns === 1 ? "" : "s"}. Credit ${tab.credit.toFixed(2)}. Settled ${tab.settled.toFixed(2)}. A model you bring is not on this tab. A model on this phone is not either.</p>
          <p className="mt-3 text-xs leading-relaxed text-white/55">You can pay this two ways. A card buys credit first, and Grok spends that before the tab grows. Or the wallet sends USDC once the tab reaches ${MIN_SETTLE.toFixed(2)}. Buying USDC onto a wallet is the other Stripe door. This one does not send USDC.</p>
          <div className="mt-3 flex gap-2">
            {[5, 10, 20].map((usd) => (
              <button key={usd} type="button" disabled={busy} onClick={() => void buyCredit(usd)} className="h-11 flex-1 rounded-full border border-[#c6a36a] text-sm font-semibold text-[#e7e2d6] disabled:opacity-40">
                Card ${usd}
              </button>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => void settle()} className="mt-3 h-11 w-full rounded-full bg-[#c6a36a] text-sm font-semibold text-[#101210] disabled:opacity-40">
            {busy ? "Waiting on the wallet" : tab.owed >= MIN_SETTLE ? `Settle $${tab.owed.toFixed(2)}` : `Settles at $${MIN_SETTLE.toFixed(2)}`}
          </button>
          <p className="mt-2 text-[11px] leading-relaxed text-white/35">The wallet pays USDC. If no fee wallet is set, the tab is shown and not collected. Talking is not blocked.</p>
        </div>
      </div>
    </div>
  );
}
