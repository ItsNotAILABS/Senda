/** A desk that is open, not finished. The trade under it is the one that already signs. */

export function AlphaMark({ line }: { line: string }) {
  return (
    <p className="mb-3 rounded-2xl border border-[#e6c15a]/35 bg-[#e6c15a]/10 px-3 py-2 text-xs leading-relaxed text-[#f3d48a]">
      <span className="font-semibold tracking-[0.14em]">ALPHA</span>
      <span className="text-white/70"> · {line}</span>
    </p>
  );
}
