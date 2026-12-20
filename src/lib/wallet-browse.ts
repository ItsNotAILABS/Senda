const PRODUCTION = new Set(["senda.pocketnova.app", "www.senda.pocketnova.app"]);
// Generated HTTPS deployment URL of this one Vercel project/team, not all vercel.app hosts.
const PREVIEW = /^senda-dev-preview-[a-z0-9]{9}-q7qx6fvztq-9008\.vercel\.app$/;
const PHANTOM = "https://phantom.com/ul/browse/";
// Carry only explicit screen selections. Never forward free text, keys, addresses,
// amounts, protection-bypass parameters or arbitrary fragments to a wallet provider.
const TRADE_DESKS = new Set("term spot world book options perps vault tape prog comms minty wrap curve basket baskets lend eco xstock futures loans bridge hedge cover pre smart ostium hl phoenix pairs kalshi poly offers slabs private stack vow nft".split(" "));
const TRADE_MARKETS = new Set("PreStocks Spot Crypto Listed Stakes Metals FX Commodities Predict Kalshi Forecast Manifold Limitless Hyperliquid Okx Dydx JupPerps Pacifica Phoenix Watch".split(" "));
const VIEW_ANCHORS: Record<string, Set<string>> = {
  "/wallets": new Set(["holdings", "activity"]),
  "/invest": new Set(["chart", "price", "orders"]),
  "/agents": new Set(["trade"]),
  "/wire": new Set(["vaults"]),
};
export const WALLET_BROWSE_UNAVAILABLE = "Wallet handoff is unavailable on this address. Open your approved Senda site or preview in the wallet’s browser, then connect there.";

export function walletOrigin(href: string): string | null {
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || u.port || u.username || u.password) return null;
    if (PRODUCTION.has(u.hostname) || PREVIEW.test(u.hostname)) return u.origin;
  } catch {
    // Missing or invalid browser address.
  }
  return null;
}

export function walletPage(current: string, page = current): URL | null {
  const origin = walletOrigin(current);
  if (!origin || !page || /[\\\u0000-\u001f\u007f]/.test(page)) return null;
  try {
    const u = new URL(page, origin);
    if (u.origin !== origin || u.username || u.password) return null;
    // Never forward an encrypted callback, sign-in URL, or Private tab key fragment.
    if (/^\/(?:wallets\/app|auth|api|private)(?:\/|$)/i.test(decodeURIComponent(u.pathname))) {
      return new URL("/wallets", origin);
    }
    const path = u.pathname.replace(/\/$/, "") || "/";
    const next = new URLSearchParams();
    if (path === "/invest") {
      for (const key of ["desk", "market", "lane"] as const) {
        const values = u.searchParams.getAll(key);
        if (values.length !== 1) continue;
        const [value] = values;
        const known = key === "desk" ? TRADE_DESKS.has(value) : key === "market" ? TRADE_MARKETS.has(value) : value === "solana";
        if (known) next.set(key, value);
      }
    }
    u.search = next.toString();
    if (u.hash && !VIEW_ANCHORS[path]?.has(u.hash.slice(1))) u.hash = "";
    return u;
  } catch {
    return null;
  }
}

export function phantomWalletBrowse(current: string, page?: string): string | null {
  const target = walletPage(current, page);
  if (!target) return null;
  return `${PHANTOM}${encodeURIComponent(target.href)}?ref=${encodeURIComponent(target.origin)}`;
}
