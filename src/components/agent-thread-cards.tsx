import { useState, type ReactNode } from "react";
import { DeskDelivery, deskCommand } from "@/components/agent-computer";
import { MarkFace } from "@/components/holding-cards";
import { placeLimit } from "@/lib/jup-limit";
import { connectPhantom, mintDecimals } from "@/lib/phantom";
import { USDC } from "@/lib/jup-exec";
import { toast } from "sonner";
import { sizeFromRisk } from "@/lib/desk-math";
import { postNotice } from "@/lib/notices";
import type { HouseListing } from "@/lib/sol-house";

export type ShowCard = { kind: "show"; symbol: string; name: string; last: number; change: number | null; premium: number | null };
export type TradeCard = { kind: "trade"; symbol: string; side: "buy" | "sell"; usd: number; mint: string; last: number };
export type NoticeCard = { kind: "notice"; title: string; body: string };
export type ConfirmCard = { kind: "confirm"; symbol: string; side: string; usd: number; line: string };
export type RiskCard = { kind: "risk"; equity: number; riskPct: number; stopPct: number };
export type TripCard = { kind: "trip"; where: string; when: string; note: string };
export type TerminalCard = { kind: "terminal"; line: string };
export type PayCard = { kind: "pay"; to: string; usd: number };
export type LimitCard = { kind: "limit"; symbol: string; side: "buy" | "sell"; usd: number; mint: string; last: number; limit: number };
export type ThreadCard = ShowCard | TradeCard | NoticeCard | ConfirmCard | RiskCard | TripCard | TerminalCard | PayCard | LimitCard;

function money(n: number): string {
  if (!(n > 0)) return "—";
  if (n >= 1) return `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return `$${n.toPrecision(3)}`;
}

function Shell({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <article className="send-glass w-full max-w-[24rem] overflow-hidden rounded-[24px]">
      <p className="px-4 pt-3 text-[10px] font-semibold tracking-[0.18em] text-white/45 uppercase">{kicker}</p>
      <div className="px-4 pt-2 pb-4">{children}</div>
    </article>
  );
}

export function ShowFace({ card }: { card: ShowCard }) {
  const up = (card.change ?? 0) >= 0;
  return (
    <Shell kicker="Show">
      <div className="flex items-center gap-3">
        <MarkFace symbol={card.symbol} size={64} className="senda-orb" />
        <div className="min-w-0">
          <p className="truncate text-sm text-white/50">{card.symbol}</p>
          <p className="font-mono text-[34px] leading-none tabular-nums">{money(card.last)}</p>
          <p className={`mt-1 text-sm ${card.change == null ? "text-white/35" : up ? "text-[#d6ff4a]" : "text-[#ff8d7a]"}`}>
            {card.change == null ? "—" : `${up ? "+" : ""}${card.change.toFixed(2)}%`}
          </p>
        </div>
      </div>
    </Shell>
  );
}

export function TradeFace({
  card,
  busy,
  onSign,
  onConfirm,
}: {
  card: TradeCard;
  busy: boolean;
  onSign: (row: { symbol: string; side: "buy" | "sell"; usd: number; mint: string }) => void;
  onConfirm: (row: ConfirmCard) => void;
}) {
  const [usd, setUsd] = useState(card.usd > 0 ? String(card.usd) : "");
  const [side, setSide] = useState(card.side);
  const n = Number(usd);
  return (
    <Shell kicker="Trade">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MarkFace symbol={card.symbol} mint={card.mint} size={56} className="senda-orb" />
          <div>
            <p className="text-sm text-white/50">{card.symbol}</p>
            <p className="font-mono text-[28px] leading-none tabular-nums">{money(card.last)}</p>
          </div>
        </div>
        <div className="flex gap-1">
          {(["buy", "sell"] as const).map((id) => (
            <button key={id} type="button" onClick={() => setSide(id)} className={`h-8 rounded-full px-3 text-xs font-semibold ${side === id ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>
              {id === "buy" ? "Buy" : "Sell"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" placeholder="Size" className="h-10 min-w-0 flex-1 rounded-full bg-white/10 px-3 font-mono text-sm outline-none" />
        <button
          type="button"
          disabled={busy || !(n > 0) || !card.mint}
          onClick={() => {
            onSign({ symbol: card.symbol, side, usd: n, mint: card.mint });
            onConfirm({ kind: "confirm", symbol: card.symbol, side, usd: n, line: "Handed to the wallet. Not a fill until it signs." });
          }}
          className="h-10 rounded-full gloss-yellow px-4 text-sm font-semibold disabled:opacity-40"
        >
          Sign
        </button>
      </div>
    </Shell>
  );
}

export function NoticeFace({ card }: { card: NoticeCard }) {
  const [title, setTitle] = useState(card.title);
  const [body, setBody] = useState(card.body);
  const [sent, setSent] = useState("");
  return (
    <Shell kicker="Notification">
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" className="h-10 w-full rounded-xl bg-white/10 px-3 text-sm outline-none" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="What happened" rows={2} className="mt-2 w-full resize-none rounded-xl bg-white/10 px-3 py-2 text-sm outline-none" />
      <button
        type="button"
        onClick={() => {
          const t = title.trim();
          const b = body.trim();
          if (!t || !b) return;
          postNotice({ kind: "news", title: t, body: b });
          setSent("On this phone.");
        }}
        className="mt-2 h-9 rounded-full bg-white px-3 text-xs font-semibold text-black"
      >
        Post
      </button>
      {sent ? <p className="mt-2 text-xs text-white/50">{sent}</p> : null}
    </Shell>
  );
}

export function ConfirmFace({ card }: { card: ConfirmCard }) {
  return (
    <Shell kicker="Confirmation">
      <p className="text-[15px] font-semibold">{card.side === "sell" ? "Sell" : "Buy"} {card.symbol}</p>
      <p className="mt-1 font-mono text-2xl tabular-nums">{money(card.usd)}</p>
      <p className="mt-2 text-sm text-white/55">{card.line}</p>
    </Shell>
  );
}

export function RiskFace({
  card,
  onTrade,
}: {
  card: RiskCard;
  onTrade: (usd: number) => void;
}) {
  const [equity, setEquity] = useState(card.equity > 0 ? String(card.equity) : "");
  const [risk, setRisk] = useState(card.riskPct > 0 ? String(card.riskPct) : "");
  const [stop, setStop] = useState(card.stopPct > 0 ? String(card.stopPct) : "");
  const sized = sizeFromRisk(Number(equity), Number(risk), Number(stop));
  const usd = "usd" in sized ? sized.usd : 0;
  return (
    <Shell kicker="Risk">
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[10px] text-white/40 uppercase">Equity
          <input value={equity} onChange={(e) => setEquity(e.target.value)} inputMode="decimal" className="mt-1 h-10 w-full rounded-xl bg-white/10 px-2 font-mono text-sm outline-none" />
        </label>
        <label className="text-[10px] text-white/40 uppercase">Risk %
          <input value={risk} onChange={(e) => setRisk(e.target.value)} inputMode="decimal" className="mt-1 h-10 w-full rounded-xl bg-white/10 px-2 font-mono text-sm outline-none" />
        </label>
        <label className="text-[10px] text-white/40 uppercase">Stop %
          <input value={stop} onChange={(e) => setStop(e.target.value)} inputMode="decimal" className="mt-1 h-10 w-full rounded-xl bg-white/10 px-2 font-mono text-sm outline-none" />
        </label>
      </div>
      <p className="mt-3 text-sm text-white/70">{"error" in sized ? sized.error : sized.why}</p>
      <button type="button" disabled={!(usd > 0)} onClick={() => onTrade(usd)} className="mt-2 h-9 rounded-full gloss-yellow px-3 text-xs font-semibold disabled:opacity-40">
        Use this size
      </button>
    </Shell>
  );
}

export function TripFace({ card }: { card: TripCard }) {
  const [where, setWhere] = useState(card.where);
  const [when, setWhen] = useState(card.when);
  const [note, setNote] = useState(card.note);
  const [kept, setKept] = useState("");
  return (
    <Shell kicker="Trip">
      <input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="Where" className="h-10 w-full rounded-xl bg-white/10 px-3 text-sm outline-none" />
      <input value={when} onChange={(e) => setWhen(e.target.value)} placeholder="When" className="mt-2 h-10 w-full rounded-xl bg-white/10 px-3 text-sm outline-none" />
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What for" className="mt-2 h-10 w-full rounded-xl bg-white/10 px-3 text-sm outline-none" />
      <button
        type="button"
        onClick={() => {
          const row = { where: where.trim(), when: when.trim(), note: note.trim() };
          if (!row.where) return;
          try {
            const prev = JSON.parse(sessionStorage.getItem("senda.trips") || "[]") as unknown[];
            sessionStorage.setItem("senda.trips", JSON.stringify([row, ...prev].slice(0, 20)));
          } catch {
            /* private mode */
          }
          setKept("Saved on this phone. Nothing was booked.");
        }}
        className="mt-2 h-9 rounded-full bg-white px-3 text-xs font-semibold text-black"
      >
        Keep
      </button>
      {kept ? <p className="mt-2 text-xs text-white/50">{kept}</p> : null}
    </Shell>
  );
}

export function TerminalFace({
  card,
  names,
  owner,
  envelopeId,
}: {
  card: TerminalCard;
  names: HouseListing[];
  owner: string;
  envelopeId: string | null;
}) {
  const [cmd, setCmd] = useState("");
  const [out, setOut] = useState(card.line);
  const [busy, setBusy] = useState(false);
  return (
    <Shell kicker="Terminal">
      <div className="font-mono text-[12px] leading-relaxed text-[#c8e6a0]">{out ? <DeskDelivery text={out} /> : "picture · pdf · auto · book · quote"}</div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = cmd.trim();
          if (!text || busy) return;
          setBusy(true);
          setCmd("");
          void deskCommand(text, { names, owner, envelopeId })
            .then((line) => setOut(line || "That is not a command on this card."))
            .catch((err) => setOut(err instanceof Error ? err.message : "It failed."))
            .finally(() => setBusy(false));
        }}
      >
        <input value={cmd} onChange={(e) => setCmd(e.target.value)} placeholder="Command" className="h-9 min-w-0 flex-1 rounded-full bg-black/40 px-3 font-mono text-xs outline-none" />
        <button type="submit" disabled={busy} className="h-9 rounded-full bg-white px-3 text-xs font-semibold text-black disabled:opacity-40">Run</button>
      </form>
    </Shell>
  );
}

export function PayFace({
  card,
  busy,
  onSign,
  onConfirm,
}: {
  card: PayCard;
  busy: boolean;
  onSign: (row: { symbol: string; side: "send"; usd: number; to: string; kind: "usdc"; amount: number; mint: string; decimals: number }) => void;
  onConfirm: (row: ConfirmCard) => void;
}) {
  const [to, setTo] = useState(card.to);
  const [usd, setUsd] = useState(card.usd > 0 ? String(card.usd) : "");
  const n = Number(usd);
  const dest = to.trim();
  return (
    <Shell kicker="Pay">
      <div className="flex items-center gap-3">
        <MarkFace symbol="USDC" size={56} className="senda-orb" />
        <p className="font-mono text-[32px] leading-none tabular-nums">{n > 0 ? money(n) : "USDC"}</p>
      </div>
      <input value={to} onChange={(e) => setTo(e.target.value)} placeholder="Solana address" spellCheck={false} className="mt-3 h-11 w-full rounded-2xl bg-black/30 px-3 font-mono text-[13px] outline-none" />
      <div className="mt-2 flex items-center gap-2">
        <input value={usd} onChange={(e) => setUsd(e.target.value)} inputMode="decimal" placeholder="USDC" className="h-11 min-w-0 flex-1 rounded-full bg-black/30 px-3 font-mono text-sm outline-none" />
        <button
          type="button"
          disabled={busy || !(n > 0) || dest.length < 32}
          onClick={() => {
            onSign({
              symbol: "USDC",
              side: "send",
              usd: n,
              to: dest,
              kind: "usdc",
              amount: n,
              mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
              decimals: 6,
            });
            onConfirm({ kind: "confirm", symbol: "USDC", side: "send", usd: n, line: `Handed ${n} USDC to the wallet for ${dest.slice(0, 4)}…${dest.slice(-4)}. Not sent until it signs.` });
          }}
          className="h-11 rounded-full gloss-yellow px-4 text-sm font-semibold disabled:opacity-40"
        >
          Sign
        </button>
      </div>
    </Shell>
  );
}

export function LimitFace({ card }: { card: LimitCard }) {
  const [px, setPx] = useState(card.limit > 0 ? String(card.limit) : "");
  const [usd, setUsd] = useState(card.usd > 0 ? String(card.usd) : "");
  const [side, setSide] = useState(card.side);
  const [busy, setBusy] = useState(false);
  const price = Number(px);
  const size = Number(usd);
  return (
    <Shell kicker="Limit">
      <div className="flex items-center gap-3">
        <MarkFace symbol={card.symbol} mint={card.mint} size={56} className="senda-orb" />
        <div>
          <p className="text-sm text-white/50">{card.symbol}</p>
          <p className="font-mono text-[28px] leading-none">{money(card.last)}</p>
        </div>
      </div>
      <div className="mt-3 flex gap-1">
        {(["buy", "sell"] as const).map((id) => (
          <button key={id} type="button" onClick={() => setSide(id)} className={`h-8 flex-1 rounded-full text-xs font-semibold ${side === id ? "bg-white text-black" : "bg-white/10 text-white/70"}`}>{id === "buy" ? "Buy" : "Sell"}</button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <input value={px} onChange={(e) => setPx(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="Limit" className="h-11 rounded-2xl bg-black/30 px-3 font-mono text-sm outline-none" />
        <input value={usd} onChange={(e) => setUsd(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" placeholder="USDC" className="h-11 rounded-2xl bg-black/30 px-3 font-mono text-sm outline-none" />
      </div>
      <button
        type="button"
        disabled={busy || !(price > 0) || !(size > 0) || !card.mint}
        onClick={() => {
          setBusy(true);
          void (async () => {
            try {
              const who = await connectPhantom();
              const decimals = await mintDecimals(card.mint);
              const tokens = BigInt(Math.max(1, Math.floor((size / price) * 10 ** decimals)));
              const usdc = String(Math.round(size * 1_000_000));
              const expiredAt = Math.floor(Date.now() / 1000) + 86_400;
              const done = await placeLimit(
                side === "buy"
                  ? { maker: who, inputMint: USDC, outputMint: card.mint, makingAmount: usdc, takingAmount: tokens.toString(), expiredAt }
                  : { maker: who, inputMint: card.mint, outputMint: USDC, makingAmount: tokens.toString(), takingAmount: usdc, expiredAt },
              );
              toast.success(`Limit resting. ${done.signature.slice(0, 8)}…`);
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "The limit did not sign.");
            } finally {
              setBusy(false);
            }
          })();
        }}
        className="mt-2 h-11 w-full rounded-full gloss-yellow text-sm font-semibold disabled:opacity-40"
      >
        {busy ? "Waiting on the wallet" : "Rest it"}
      </button>
    </Shell>
  );
}

export function liveShow(names: HouseListing[], symbol?: string): ShowCard | null {
  const want = symbol?.trim().toLowerCase();
  const row = (want ? names.find((n) => n.symbol.toLowerCase() === want) : null) ?? names.find((n) => n.symbol && n.last > 0);
  if (!row) return null;
  return { kind: "show", symbol: row.symbol, name: row.name, last: row.last, change: row.change24h ?? null, premium: row.premium ?? null };
}

export function liveTrade(names: HouseListing[], symbol?: string, side: "buy" | "sell" = "buy", usd = 0): TradeCard | null {
  const show = liveShow(names, symbol);
  if (!show) return null;
  const row = names.find((n) => n.symbol === show.symbol);
  return { kind: "trade", symbol: show.symbol, side, usd, mint: row?.mint || "", last: show.last };
}
