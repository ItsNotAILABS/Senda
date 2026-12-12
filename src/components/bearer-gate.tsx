export function BearerGate({ open, onAgree, onClose }: { open: boolean; onAgree: () => void; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-end bg-black/75 p-4 sm:place-items-center" role="dialog" aria-modal="true" aria-labelledby="bearer-gate-title">
      <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-[#10131c] p-5 text-white shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
        <p className="text-[11px] uppercase tracking-[0.16em] text-[#d7e36a]">Before any bearer moves</p>
        <h2 id="bearer-gate-title" className="mt-2 text-2xl font-semibold tracking-tight">This is not a send to a wallet.</h2>
        <ul className="mt-4 space-y-2 text-sm leading-relaxed text-white/70">
          <li>A send pays an address. A bearer pays whoever holds the code.</li>
          <li>The QR, the link, and the token are the same instrument.</li>
          <li>Senda does not keep the key. Lose the code and the USDC in it is gone.</li>
          <li>Putting USDC in is a real signature from your wallet. Claiming it moves that USDC out.</li>
          <li>Handing someone the code does not touch Solana. They can claim it later.</li>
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
