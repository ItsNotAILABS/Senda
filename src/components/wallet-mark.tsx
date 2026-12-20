import { useState } from "react";
import type { WalletId } from "@/lib/wallets";

/** Marks published by the wallets themselves, via the Solana wallet-adapter and the MetaMask brand file. */
const FILE: Partial<Record<WalletId, { src: string; pad?: boolean }>> = {
  phantom: { src: "/wallet-marks/phantom.svg" },
  solflare: { src: "/wallet-marks/solflare.svg" },
  backpack: { src: "/wallet-marks/backpack.png" },
  bitget: { src: "/wallet-marks/bitkeep.svg" },
  trust: { src: "/wallet-marks/trust.svg" },
  "coinbase-sol": { src: "/wallet-marks/coinbase.svg" },
  coinbase: { src: "/wallet-marks/coinbase.svg" },
  nightly: { src: "/wallet-marks/nightly.svg" },
  coin98: { src: "/wallet-marks/coin98.svg" },
  metamask: { src: "/wallet-marks/metamask.svg", pad: true },
};

const FALLBACK: Partial<Record<WalletId, { bg: string; fg: string; letter: string }>> = {
  phantom: { bg: "#ab9ff2", fg: "#211b39", letter: "P" },
  solflare: { bg: "#23130a", fg: "#ff9b59", letter: "S" },
  okx: { bg: "#171717", fg: "#fff", letter: "OX" },
  bitget: { bg: "#142b31", fg: "#79e7f2", letter: "BG" },
  trust: { bg: "#1953e2", fg: "#fff", letter: "T" },
  "coinbase-sol": { bg: "#1740eb", fg: "#fff", letter: "C" },
  coinbase: { bg: "#1740eb", fg: "#fff", letter: "C" },
  nightly: { bg: "#231636", fg: "#d3aaff", letter: "N" },
  coin98: { bg: "#272112", fg: "#ffdf8b", letter: "98" },
  metamask: { bg: "#442512", fg: "#ff9c52", letter: "M" },
  backpack: { bg: "#e33e3f", fg: "#fff", letter: "B" },
  glow: { bg: "#7c5cfc", fg: "#fff", letter: "G" },
  rabby: { bg: "#7084ff", fg: "#0c1020", letter: "R" },
  brave: { bg: "#fb542b", fg: "#fff", letter: "B" },
};

export function WalletMark({ id, size = 36 }: { id: WalletId; size?: number }) {
  const file = FILE[id];
  const [failed, setFailed] = useState<string | null>(null);
  if (file && failed !== file.src) {
    return (
      <span className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[22%] bg-white" style={{ width: size, height: size }}>
        <img src={file.src} alt="" onError={() => setFailed(file.src)} width={size} height={size} className={file.pad ? "h-[72%] w-[72%] object-contain" : "h-full w-full object-cover"} />
      </span>
    );
  }
  const mark = FALLBACK[id] ?? { bg: "#2a2a2e", fg: "#fff", letter: "?" };
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true" className="shrink-0">
      <rect width="36" height="36" rx="8" fill={mark.bg} />
      <text x="18" y="23" textAnchor="middle" fontFamily="ui-sans-serif, system-ui, sans-serif" fontSize={mark.letter.length > 1 ? "12" : "15"} fontWeight="700" fill={mark.fg}>
        {mark.letter}
      </text>
    </svg>
  );
}
