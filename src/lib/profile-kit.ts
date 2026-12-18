/** The picture on a profile, and the sticker that can ride on a swap. Stored on this device. */

const KEY = "senda.profile.kit.v1";

export type ProfileKit = {
  badge: string;
  stickers: string[];
  made: string[];
};

export const HOUSE_BADGES = [
  { id: "long", name: "Long / short", src: "/markets/long.jpg" },
  { id: "metals", name: "Metals", src: "/markets/metals.jpg" },
  { id: "crypto", name: "Crypto", src: "/markets/crypto.jpg" },
  { id: "private", name: "Private", src: "/markets/private.jpg" },
  { id: "stocks", name: "Stocks", src: "/markets/stocks.jpg" },
  { id: "pre", name: "Pre-IPO", src: "/markets/pre.jpg" },
  { id: "predict", name: "Predict", src: "/markets/predict.jpg" },
  { id: "poly", name: "Polymarket", src: "/markets/poly.jpg" },
  { id: "perps", name: "Perps", src: "/markets/perps.jpg" },
  { id: "mexico", name: "México", src: "/markets/mexico.jpg" },
  { id: "brasil", name: "Brasil", src: "/markets/brasil.jpg" },
  { id: "stack", name: "Stack", src: "/markets/stack.jpg" },
  { id: "vow", name: "Conviction", src: "/markets/vow.jpg" },
  { id: "cash", name: "Cash", src: "/markets/cash.jpg" },
  { id: "swap", name: "Swap", src: "/markets/swap.jpg" },
] as const;

/** Original marks in the language people already send. Not someone else's sticker pack. */
export const FLOOR_STICKERS = [
  { id: "gm", name: "GM", src: "/stickers/gm.svg" },
  { id: "gg", name: "GG", src: "/stickers/gg.svg" },
  { id: "fire", name: "Fire", src: "/stickers/fire.svg" },
  { id: "rocket", name: "Rocket", src: "/stickers/rocket.svg" },
  { id: "diamond", name: "Diamond", src: "/stickers/diamond.svg" },
  { id: "crown", name: "Crown", src: "/stickers/crown.svg" },
  { id: "salute", name: "Salute", src: "/stickers/salute.svg" },
  { id: "wagmi", name: "WAGMI", src: "/stickers/wagmi.svg" },
] as const;

const EMPTY: ProfileKit = { badge: HOUSE_BADGES[0].src, stickers: [], made: [] };

export function readKit(): ProfileKit {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as ProfileKit;
    if (!parsed || typeof parsed.badge !== "string" || !Array.isArray(parsed.stickers)) return EMPTY;
    return { badge: parsed.badge, stickers: parsed.stickers.slice(0, 3), made: Array.isArray(parsed.made) ? parsed.made.slice(0, 12) : [] };
  } catch {
    return EMPTY;
  }
}

export function writeKit(next: ProfileKit) {
  const kit = { badge: next.badge, stickers: next.stickers.slice(0, 3), made: next.made.slice(0, 12) };
  window.localStorage.setItem(KEY, JSON.stringify(kit));
  window.dispatchEvent(new Event("senda-kit"));
  return kit;
}
