import type { WalletId } from "@/lib/wallets";

/** Marks published by the wallets themselves, via the Solana wallet-adapter and the MetaMask brand file. */
const FILE: Partial<Record<WalletId, { src: string; pad?: boolean }>> = {
  phantom: { src: "/wallets/phantom.svg" },
  solflare: { src: "/wallets/solflare.svg" },
  okx: { src: "/wallets/okx.svg", pad: true },
  bitget: { src: "/wallets/bitkeep.svg" },
  trust: { src: "/wallets/trust.svg" },
  "coinbase-sol": { src: "/wallets/coinbase.svg" },
  coinbase: { src: "/wallets/coinbase.svg" },
  nightly: { src: "/wallets/nightly.svg" },
  coin98: { src: "/wallets/coin98.svg" },
  metamask: { src: "/wallets/metamask.svg", pad: true },
};

const FALLBACK: Partial<Record<WalletId, { bg: string; fg: string; letter: string }>> = {
  backpack: { bg: "#e33e3f", fg: "#fff", letter: "B" },
  glow: { bg: "#7c5cfc", fg: "#fff", letter: "G" },
  rabby: { bg: "#7084ff", fg: "#0c1020", letter: "R" },
  brave: { bg: "#fb542b", fg: "#fff", letter: "B" },
};

export function WalletMark({ id, size = 36 }: { id: WalletId; size?: number }) {
  const file = FILE[id];
  if (file) {
    return (
      <span className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[22%] bg-white" style={{ width: size, height: size }}>
        <img src={file.src} alt="" width={size} height={size} className={file.pad ? "h-[72%] w-[72%] object-contain" : "h-full w-full object-cover"} />
      </span>
    );
  }
  const mark = FALLBACK[id] ?? { bg: "#2a2a2e", fg: "#fff", letter: "?" };
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect width="36" height="36" rx="8" fill={mark.bg} />
      <text x="18" y="23" textAnchor="middle" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize="15" fontWeight="700" fill={mark.fg}>
        {mark.letter}
      </text>
    </svg>
  );
}
