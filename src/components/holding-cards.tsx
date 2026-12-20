import { Link } from "@tanstack/react-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { brandIcon, equityIcon, listedMint, loadFaceBook, tokenListIcon, trustIcon, type FaceRow } from "@/lib/face-book";
import type { HoldMove } from "@/lib/hold-tape";
import type { TokenMark } from "@/lib/token-mark";

export type HoldingRow = {
  mint: string;
  symbol: string;
  name: string;
  qty: number;
  value: number;
  where: "share" | "pre" | "coin" | "cash";
};

function qty(n: number): string {
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (n >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumFractionDigits: 6 });
}

function usd(n: number): string {
  if (!(n > 0)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n < 1 ? 4 : 2 });
}

function pct(n: number | null): string {
  if (n == null) return "—";
  return `${n > 0 ? "+" : ""}${n.toFixed(2)}%`;
}

const KNOWN: Record<string, string> = {
  So11111111111111111111111111111111111111112: "Solana",
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USD Coin",
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: "Tether",
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: "Jupiter",
  "27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4": "Jupiter LP",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh": "Bitcoin",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs": "Ether",
};

export function ValueLine({ points, down, className }: { points: number[]; down: boolean; className?: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 320;
  const h = 78;
  const coords = points.map((n, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - ((n - min) / span) * (h - 10) - 4;
    return [x, y] as const;
  });
  const d = coords.map((c, i) => `${i ? "L" : "M"}${c[0].toFixed(1)} ${c[1].toFixed(1)}`).join(" ");
  const flat = points.every((n) => n === points[0]);
  const color = flat ? "rgba(255,255,255,0.55)" : down ? "#ff5d73" : "#c6f56a";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-[72px] w-full", className)} role="img" aria-label={down ? "Down over the day" : "Up over the day"}>
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={color} opacity="0.16" />
      <path d={d} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Quantity times each close, plus cash held flat. A missing close drops the line. */
export function bookLine(rows: { qty: number; line?: number[] }[], cash = 0): number[] {
  const series = rows.filter((row) => row.qty > 0 && row.line && row.line.length > 1);
  if (!series.length) return [];
  const n = Math.min(...series.map((row) => row.line!.length));
  if (n < 2) return [];
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let sum = cash;
    let used = false;
    for (const row of series) {
      const close = row.line![row.line!.length - n + i];
      if (!(close > 0)) continue;
      sum += row.qty * close;
      used = true;
    }
    if (used) out.push(sum);
  }
  return out;
}

export function LineGlance({ points }: { points: number[]; down?: boolean }) {
  if (points.length < 2) return null;
  const open = points[0];
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const y = (p: number) => 30 - ((p - min) / span) * 26;
  const base = y(open);
  return (
    <svg viewBox="0 0 100 32" className="mt-3 h-8 w-full" aria-hidden>
      <line x1="0" x2="100" y1={base} y2={base} stroke="rgba(255,255,255,0.45)" strokeDasharray="2 2" strokeWidth="1" />
      {points.slice(1).map((p, i) => {
        const a = points[i];
        const x1 = (i / (points.length - 1)) * 100;
        const x2 = ((i + 1) / (points.length - 1)) * 100;
        const above = p >= open;
        return <line key={i} x1={x1} y1={y(a)} x2={x2} y2={y(p)} stroke={above ? "var(--color-up)" : "var(--color-down)"} strokeWidth="1.75" strokeLinecap="round" />;
      })}
    </svg>
  );
}

type Face = { icon: string; name: string; symbol: string };
let byMint: Record<string, Face> = {};
let bySymbol: Record<string, Face> = {};
const subs = new Set<() => void>();
let loading = false;

function emit() {
  for (const fn of subs) fn();
}

export function startFaces() {
  if (loading || typeof window === "undefined") return;
  loading = true;
  loadFaceBook()
    .then((rows: FaceRow[]) => {
      const mints: Record<string, Face> = {};
      const symbols: Record<string, Face> = {};
      for (const row of rows) {
        const face = { icon: row.icon, name: row.name, symbol: row.symbol };
        if (row.mint) mints[row.mint] = face;
        if (row.symbol) symbols[row.symbol.toUpperCase()] = face;
      }
      byMint = mints;
      bySymbol = symbols;
      emit();
    })
    .catch(() => undefined);
}

function subscribe(fn: () => void) {
  subs.add(fn);
  return () => subs.delete(fn);
}

export function useFace(mint?: string, symbol?: string): Face | null {
  return useSyncExternalStore(
    subscribe,
    () => (mint && byMint[mint]) || (symbol && bySymbol[symbol.toUpperCase()]) || null,
    () => null,
  );
}

function usableIcon(src?: string): src is string {
  return !!src && (src.startsWith("/") || src.startsWith("https://") || src.startsWith("http://"));
}

export function MarkFace({ icon, symbol, mint, size = 36, fill = false, className }: { icon?: string; symbol: string; mint?: string; size?: number; fill?: boolean; className?: string }) {
  const face = useFace(mint, symbol);
  const resolved = mint || listedMint(symbol);
  const stock = !!mint && (mint.startsWith("Xs") || mint.startsWith("Pre"));
  const chain = [brandIcon(symbol), equityIcon(symbol), icon, face?.icon, stock ? "" : tokenListIcon(resolved), stock ? "" : trustIcon(resolved)].filter(usableIcon);
  const [step, setStep] = useState(0);
  useEffect(() => setStep(0), [mint, symbol, icon, face?.icon]);
  const src = chain[step];
  const box = fill ? undefined : { width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.28)) };
  const shape = "shrink-0 rounded-full bg-[#16181d] object-contain ring-1 ring-inset ring-white/12";
  if (!src) {
    const letters = (symbol || "?").replace(/x$/i, "").slice(0, 2).toUpperCase();
    return (
      <span className={cn("grid place-items-center rounded-full bg-[#1c1c1e] font-semibold tracking-tight text-white ring-1 ring-inset ring-white/15", fill && "size-full text-[0.32em]", className)} style={box}>
        {letters}
      </span>
    );
  }
  return <img src={src} alt="" onError={() => setStep((n) => n + 1)} className={cn(shape, fill && "size-full", className)} style={fill ? undefined : { width: size, height: size, padding: Math.max(3, Math.round(size * 0.12)) }} />;
}

function labelOf(symbol: string, name: string): { title: string; sub: string } {
  const ticker = symbol.length > 12 ? `${symbol.slice(0, 4)}…${symbol.slice(-4)}` : symbol;
  const named = name && name !== symbol && name.length < 42 ? name : "";
  return named ? { title: named, sub: ticker } : { title: ticker, sub: "" };
}

export function HoldingCards({
  rows,
  moves,
  marks = {},
  className,
  activeMint,
  onOpen,
}: {
  rows: HoldingRow[];
  moves: Record<string, HoldMove>;
  marks?: Record<string, TokenMark>;
  className?: string;
  activeMint?: string;
  onOpen?: (row: HoldingRow) => void;
}) {
  if (!rows.length) return null;
  return (
    <ul className={cn("flex flex-col", className)}>
      {rows.map((row) => {
        const move = moves[row.mint];
        const px = move?.price || (row.qty > 0 && row.value > 0 ? row.value / row.qty : 0);
        const value = row.value > 0 ? row.value : px ? row.qty * px : 0;
        const day = move?.day ?? null;
        const mark = marks[row.mint];
        const on = activeMint === row.mint;
        const symbol = mark?.symbol || row.symbol;
        const { title, sub } = labelOf(symbol, mark?.name || KNOWN[row.mint] || "");
        const down = (day ?? 0) < 0;
        const body = (
          <>
            <MarkFace icon={mark?.icon} symbol={symbol.length > 12 ? title : symbol} mint={row.mint} size={40} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{title}</span>
              <span className="block truncate font-mono text-[12px] text-white/45">{qty(row.qty)}{sub ? ` ${sub}` : ""}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block font-mono text-[15px] tabular-nums">{value > 0 ? usd(value) : "—"}</span>
              <span className={cn("block font-mono text-[12px] tabular-nums", day == null ? "text-white/35" : down ? "text-[#ff5d73]" : "text-[#c6f56a]")}>{pct(day)}</span>
            </span>
          </>
        );
        const cls = cn("flex w-full items-center gap-3 py-2.5 text-left", on && "opacity-100");
        if (onOpen) {
          return (
            <li key={row.mint}>
              <button type="button" onClick={() => onOpen(row)} className={cls}>{body}</button>
            </li>
          );
        }
        if (row.where === "share") {
          return (
            <li key={row.mint}>
              <Link to="/equities" className={cls}>{body}</Link>
            </li>
          );
        }
        if (row.where === "pre") {
          return (
            <li key={row.mint}>
              <Link to="/pre" className={cls}>{body}</Link>
            </li>
          );
        }
        if (row.where === "coin") {
          return (
            <li key={row.mint}>
              <Link to="/invest" search={{ desk: "tape", find: row.mint }} className={cls}>{body}</Link>
            </li>
          );
        }
        return (
          <li key={row.mint}>
            <div className={cls}>{body}</div>
          </li>
        );
      })}
    </ul>
  );
}