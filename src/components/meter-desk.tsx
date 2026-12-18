import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { EventBoard } from "@/components/event-board";
import { x402Ticket, type X402Ticket } from "@/lib/x402-nets";
import { payUsdcEvm } from "@/lib/usdc-evm";
import { checkParallaxDevnet, PARALLAX_CLUSTER, PARALLAX_RPC } from "@/lib/parallax-devnet";
import { getLiquifyLadder, type LiquifyResult } from "@/lib/liquify";
import { appendAudit } from "@/lib/agent-rail/audit";
import { billBody } from "@/lib/agent-rail/sdk";
import { loadSettlements, proveExact, type ExactProof, type Settlement } from "@/lib/x402-proof";
import { payUsdc } from "@/lib/solana-pay";
import { isSeat, loadIssues } from "@/lib/product-issue";
import { billSeats, DAY_TURNS, TURNS } from "@/lib/agent-cost";
import { dayBooks, traderBook } from "@/lib/desk-books";
import { useWalletCtx as useWallet } from "@/lib/wallet-context";

const field = "min-h-12 w-full rounded-2xl border border-white/10 bg-black/30 px-4 text-sm outline-none";
const SOL = "So11111111111111111111111111111111111111112";

export function MeterDesk() {
  const wallet = useWallet();
  const owner = wallet.w.links.find((link) => link.kind === "phantom" || link.kind === "solana")?.address ?? "";
  const issues = loadIssues().filter((row) => isSeat(row.kind) && row.sig);
  const [wedge, setWedge] = useState<"liquidity" | "book" | "license">("liquidity");
  const [payTo, setPayTo] = useState("");
  const [price, setPrice] = useState("0.25");
  const [mint, setMint] = useState(SOL);
  const [issueId, setIssueId] = useState(issues[0]?.hash ?? "");
  const [required, setRequired] = useState<X402Ticket | null>(null);
  const [picked, setPicked] = useState("");
  const [sig, setSig] = useState("");
  const [proof, setProof] = useState<ExactProof | null>(null);
  const [book, setBook] = useState<Settlement[]>([]);
  const [ladder, setLadder] = useState<LiquifyResult | null>(null);
  const [busy, setBusy] = useState("");
  const [devUsd, setDevUsd] = useState("5");
  const [devImpact, setDevImpact] = useState("0.4");
  const [devBudget, setDevBudget] = useState("20");
  const [devNote, setDevNote] = useState("");
  const payRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setBook(loadSettlements());
    if (required) payRef.current?.scrollIntoView({ block: "center" });
  }, [proof, required]);

  function build() {
    const issue = issues.find((row) => row.hash === issueId);
    let usd = Number(price);
    let description = wedge === "liquidity" ? "Four-size liquidity brief" : "Event book brief";
    let url = wedge === "liquidity" ? "/liquify" : "/agents/meter";
    let to = payTo.trim();
    if (wedge === "license") {
      if (!issue) return toast.error("Publish a license on Launch first.");
      if (issue.makerBps !== 10000) return toast.error("This license has a split. Exact pays one address. Pay the split on Launch.");
      usd = issue.priceUsd;
      description = `License ${issue.title}`.slice(0, 80);
      url = "/solana/launch";
      to = issue.maker;
    }
    const next = x402Ticket({ payTo: to, usd, description, url });
    if ("error" in next) return toast.error(next.error);
    setRequired(next);
    setPicked(next.accepts[0]?.id ?? "");
    setSig("");
    setProof(null);
    setLadder(null);
  }

  async function pay() {
    if (!required) return;
    const ticket = required.accepts.find((row) => row.id === picked) ?? required.accepts[0];
    if (!ticket) return;
    if (ticket.kind === "solana" && !owner) return toast.error("Connect a Solana wallet. It pays. This desk does not.");
    setBusy("pay");
    try {
      if (ticket.kind === "evm") {
        if (!ticket.evm) throw new Error("That chain cannot send USDC from this wallet.");
        const hash = await payUsdcEvm(ticket.evm, ticket.payTo, required.usd);
        setSig(hash);
        toast.success(required.fee.usd > 0 ? "Signed. The payee got the ticket. The desk cut is collected on Solana, not on this chain." : "Signed. The payee got the ticket.");
        return;
      }
      const paid = await payUsdc({
        owner,
        to: ticket.payTo,
        usd: required.usd,
        memo: `x402 exact ${ticket.amount}`,
      });
      setSig(paid.signature);
      try {
        const shown = await proveExact(paid.signature, ticket.payTo, ticket.amount, required.resource.url);
        setProof(shown);
        if (!shown.ok) {
          toast.error(shown.line);
          return;
        }
        toast.success(shown.line);
        appendAudit(billBody({
          kind: "platform",
          agent: "meter",
          payTo: ticket.payTo,
          amount: ticket.amount,
          resource: required.resource.url,
          transaction: shown.signature,
        }));
        if (wedge === "liquidity") {
          const quoted = await getLiquifyLadder({ data: { mint: mint.trim() } });
          setLadder(quoted);
        }
      } catch {
        setProof({ ok: false, line: "The chain did not answer. Nothing was settled." });
        toast.error("The chain did not answer. Nothing was settled.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Nothing was paid.");
    } finally {
      setBusy("");
    }
  }

  function runDevnet() {
    const row = checkParallaxDevnet({
      cluster: PARALLAX_CLUSTER,
      usd: Number(devUsd),
      impact: Number(devImpact),
      budget: Number(devBudget),
    });
    setDevNote(row.why);
  }

  const ticket = required?.accepts.find((row) => row.id === picked) ?? required?.accepts[0];

  return (
    <div className="space-y-3 px-3 py-3 pb-28">
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <p className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">Agent cost</p>
        <h2 className="mt-1 text-[1.35rem] font-semibold tracking-tight">One user pays the same at 10 or at 1,000.</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          A Senda model turn is taken off that account before the model is asked. If the model does not answer, the cents go back. A key you bring, or a model on the phone, is not charged here. Reading the tape, the wire, or a receipt is not a turn. The host answers those once and every user in that minute reads the same pull. A trade is not in this number. The wallet still signs it.
        </p>
        <ul className="mt-3 space-y-1">
          {TURNS.map((row) => (
            <li key={row.id} className="flex justify-between font-mono text-xs text-white/70">
              <span>{row.name}</span>
              <span>${row.usd.toFixed(2)} a turn</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] tracking-[0.14em] text-white/35 uppercase">Desk model · {DAY_TURNS} turns a day · not a cap</p>
        <ul className="mt-2 space-y-1">
          {billSeats().map((row) => (
            <li key={row.users} className="flex justify-between font-mono text-xs text-white/70">
              <span>{row.users} users</span>
              <span>${row.perUser.toFixed(2)} each · ${row.desk.toFixed(0)} desk</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <p className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">One user, one day</p>
        <h2 className="mt-1 text-[1.35rem] font-semibold tracking-tight">Cost and profit, kept apart.</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          A market fill is 0.10%. A limit, a stop, or a TWAP is 0.05%. A send is 0.10% with no ceiling, free under $5. A convert, and the automatic SOL top-up, are free. An agent pays the market fee and does not also spend a credit. Over $50 is not free. Ten Brief turns a day are free when the account has not paid. A key you bring, or a model on the phone, opens only after the account has paid.
        </p>
        <ul className="mt-3 space-y-2">
          {dayBooks(false).map((row) => (
            <li key={row.id} className="rounded-xl border border-white/10 px-3 py-2">
              <div className="flex justify-between gap-3 font-mono text-xs">
                <span>{row.name}</span>
                <span className="text-white/70">cost ${row.cost.toFixed(2)} · keep ${row.profit.toFixed(2)}</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-white/40">{row.line}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[11px] tracking-[0.14em] text-white/35 uppercase">A week. 4 sends and 4 trades, each 10% of the account. 60% chat the free Brief.</p>
        <ul className="mt-2 space-y-2">
          {[traderBook(100), traderBook(1000)].map((row) => (
            <li key={row.users} className="rounded-xl border border-white/10 px-3 py-2 font-mono text-xs text-white/70">
              <p>{row.users} traders</p>
              <p className="mt-1">sends ${row.send.toFixed(0)} · trades ${row.trade.toFixed(0)} · chat cost ${row.chatCost.toFixed(0)} · keep ${row.profit.toFixed(0)}</p>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <p className="text-[11px] tracking-[0.16em] text-[#c6a36a] uppercase">Meter</p>
        <h2 className="mt-1 text-[1.35rem] font-semibold tracking-tight">Charge an exact amount.</h2>
        <p className="mt-2 text-sm leading-relaxed text-white/55">
          One payee. The wallet signs. Nothing opens until the transfer matches the ticket.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {([
            ["liquidity", "Quote"],
            ["book", "Book"],
            ["license", "License"],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" onClick={() => { setWedge(id); setRequired(null); setSig(""); setProof(null); }} className={`h-8 rounded-full px-3 text-[13px] font-semibold ${wedge === id ? "bg-white text-black" : "bg-white/10 text-white/75"}`}>
              {label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-[13px] text-white/45">
          {wedge === "liquidity"
            ? "A Jupiter quote after the ticket is paid."
            : wedge === "book"
              ? "The book below is public. The ticket pays the address you name."
              : "A license that pays the maker in full."}
        </p>
        {wedge === "license" ? (
          <select value={issueId} onChange={(e) => setIssueId(e.target.value)} aria-label="License" className={`mt-3 ${field}`}>
            {issues.length === 0 ? <option value="">No published license on this phone</option> : null}
            {issues.map((row) => (
              <option key={row.hash} value={row.hash}>{row.kind} · {row.title} · ${row.priceUsd}</option>
            ))}
          </select>
        ) : (
          <>
            <input value={payTo} onChange={(e) => setPayTo(e.target.value)} placeholder="Payee wallet" aria-label="Payee" className={`mt-3 ${field} font-mono text-xs`} />
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" aria-label="Ticket price" placeholder="USDC" className={`mt-2 ${field} font-mono`} />
          </>
        )}
        {wedge === "liquidity" ? (
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setMint(SOL)} className={`h-8 rounded-full px-3 text-[13px] font-semibold ${mint === SOL ? "bg-white text-black" : "bg-white/10"}`}>SOL</button>
            <button type="button" onClick={() => setMint("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v")} className={`h-8 rounded-full px-3 text-[13px] font-semibold ${mint !== SOL ? "bg-white text-black" : "bg-white/10"}`}>USDC</button>
          </div>
        ) : null}
        <button type="button" onClick={build} className="mt-3 h-12 w-full rounded-full bg-[#d6ff4a] text-sm font-semibold text-black">
          Make the ticket
        </button>
        {ticket ? (
          <div className="mt-3 rounded-2xl glass p-3 text-sm">
            <p className="font-semibold">{required?.resource.description}</p>
            <p className="mt-1 text-xs text-white/60">{required?.fee.line}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {required?.accepts.map((row) => (
                <button key={row.id} type="button" onClick={() => setPicked(row.id)} className={`min-h-10 rounded-full px-3 text-xs font-semibold ${picked === row.id ? "bg-white text-black" : "bg-white/10 text-white/80"}`}>
                  {row.label}
                </button>
              ))}
            </div>
            <p className="mt-2 font-mono text-xs text-white/60">exact · {ticket.label} · ${required?.usd.toFixed(2)} USDC{required && required.fee.usd > 0 ? ` + $${required.fee.usd.toFixed(2)} on Solana` : ""}</p>
            <button ref={payRef} type="button" disabled={Boolean(busy)} onClick={() => void pay()} className="mt-3 min-h-12 w-full rounded-full bg-white text-sm font-semibold text-black disabled:opacity-40">
              {busy === "pay" ? "Waiting for Phantom" : "Pay the exact ticket"}
            </button>
            <p className="mt-2 break-all font-mono text-[11px] text-white/45">{ticket.network}</p>
            <p className="mt-1 break-all font-mono text-[11px] text-white/45">pay {ticket.payTo}</p>
            {proof?.ok ? (
              <div className="mt-3 rounded-2xl border border-white/10 bg-black/40 p-3">
                <p className="text-[11px] tracking-[0.14em] text-white/45 uppercase">Settlement</p>
                <p className="mt-1 font-semibold">{proof.line}</p>
                <p className="mt-2 font-mono text-[11px] text-white/55">payer {proof.settlement.payer}</p>
                <p className="mt-1 font-mono text-[11px] text-white/55">payee {proof.settlement.payTo}</p>
                <p className="mt-1 font-mono text-[11px] text-white/55">{proof.settlement.network}</p>
                <a className="mt-2 block break-all text-xs text-white underline" href={`https://solscan.io/tx/${proof.settlement.transaction}`} target="_blank" rel="noreferrer">{proof.settlement.transaction}</a>
              </div>
            ) : proof ? <p className="mt-2 text-xs text-down">{proof.line}</p> : null}
            {!proof?.ok && sig ? <a className="mt-2 block break-all text-xs text-white/70 underline" href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noreferrer">Transfer {sig.slice(0, 8)}…</a> : null}
          </div>
        ) : null}
        {ladder ? (
          <ul className="mt-3 space-y-2 text-sm">
            <li className="text-xs text-white/45">{ladder.source}. {ladder.note}</li>
            {ladder.sizes.map((row) => (
              <li key={row.usd} className="flex justify-between gap-3 font-mono text-xs">
                <span>${row.usd}</span>
                <span className="text-right text-white/70">{row.status === "available" ? `${row.quote?.router || "Jupiter"}${row.quote?.impactPct != null ? ` · ${row.quote.impactPct}%` : ""}` : row.reason || "No quote"}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {book.length ? (
          <ul className="mt-4 space-y-2">
            {book.slice(0, 6).map((row) => (
              <li key={row.transaction} className="rounded-2xl border border-white/10 px-3 py-2">
                <p className="text-sm font-semibold">${(Number(row.amount) / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} settled</p>
                <p className="mt-1 font-mono text-[11px] text-white/50">{row.payer.slice(0, 4)}…{row.payer.slice(-4)} → {row.payTo.slice(0, 4)}…{row.payTo.slice(-4)}</p>
                <a className="mt-1 block font-mono text-[11px] text-white/70 underline" href={`https://solscan.io/tx/${row.transaction}`} target="_blank" rel="noreferrer">{row.transaction.slice(0, 12)}…</a>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-3 text-xs text-white/40">
          <Link to="/liquify" className="underline">Liquify</Link> is the quote curve. <Link to="/solana/launch" className="underline">Launch</Link> is the license. <Link to="/invest" className="underline">Trade</Link> is the book you sign yourself.
        </p>
      </section>

      <section className="rounded-[22px] border border-white/10 bg-[#10131c] p-5">
        <p className="font-mono text-[11px] tracking-[0.16em] text-accent uppercase">Parallax · {PARALLAX_CLUSTER}</p>
        <h2 className="mt-1 text-lg font-semibold">A separate devnet control.</h2>
        <p className="mt-1 text-sm text-muted">This check only accepts devnet. It does not read the mainnet spend cap, it does not sign, and it cannot move USDC. RPC {PARALLAX_RPC}.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <input value={devUsd} onChange={(e) => setDevUsd(e.target.value)} aria-label="Devnet size" inputMode="decimal" className={`${field} font-mono`} />
          <input value={devImpact} onChange={(e) => setDevImpact(e.target.value)} aria-label="Devnet impact" inputMode="decimal" className={`${field} font-mono`} />
          <input value={devBudget} onChange={(e) => setDevBudget(e.target.value)} aria-label="Devnet budget" inputMode="decimal" className={`${field} font-mono`} />
        </div>
        <button type="button" onClick={runDevnet} className="mt-3 min-h-12 w-full rounded-full bg-white/10 text-sm font-semibold">
          Run the devnet check
        </button>
        {devNote ? <p className="mt-2 text-sm text-white/70">{devNote}</p> : null}
      </section>

      <EventBoard />
    </div>
  );
}
