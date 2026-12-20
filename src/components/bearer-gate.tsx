export function BearerGate({ open, onAgree, onClose }: { open: boolean; onAgree: () => void; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-end bg-black/75 p-4 sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="bearer-gate-title">
      <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-[#10131c] p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Before any bearer moves</p>
        <h2 id="bearer-gate-title" className="mt-2 text-2xl font-semibold tracking-tight">This is not a send to a wallet.</h2>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-white/70">
          <li>The amount you pick goes in whole. A little SOL from your wallet goes in beside it. That SOL is not taken from the amount.</li>
          <li>QR, link, and token are three ways to hand the same code. Scanning, tapping, and pasting open the same claim.</li>
          <li>Their wallet is not charged. The SOL already in the code pays the fee and opens the account. If it is short, nothing moves.</li>
          <li>Senda does not keep the key. Lose the code and what is in it is gone. Handing the code does not touch Solana.</li>
        </ul>
        <button type="button" onClick={onAgree} className="mt-5 h-12 w-full rounded-full bg-[#d7e36a] text-sm font-semibold text-black">
          I understand. Continue.
        </button>
        <button type="button" onClick={onClose} className="mt-2 h-11 w-full rounded-full border border-white/15 text-sm text-white/70">
          Not now
        </button>
      </div>
    </div>
  );
}
