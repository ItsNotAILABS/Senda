/** The wallet is the tenant. The desk still opens before a wallet is bound. */

const PUBLIC = new Set([
  "senda.seen.v1",
  "senda.howto.v1",
  "senda.passport.v1",
  "senda.privacy.v1",
  "senda.phantom.account",
  "senda.passkey.v1",
  "senda.vault.park.v1",
  "senda.lang",
]);

let owner = "";

export function bindDesk(next: string) {
  owner = next.trim();
}

export function deskOwner(): string {
  return owner;
}

function walletTail(key: string): string {
  const cut = key.lastIndexOf(".");
  return cut < 0 ? "" : key.slice(cut + 1);
}

export function looksLikeWallet(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

/**
 * Before a wallet is bound, the desk still saves on this phone.
 * After a wallet is bound, private keys are that wallet's slot.
 */
export function scopedKey(key: string): string | null {
  if (!key.startsWith("senda.") && !key.startsWith("the-pit.")) return key;
  if (PUBLIC.has(key) || key.endsWith(".claim")) return key;
  if (!owner) return key;
  if (walletTail(key) === owner) return key;
  return `${key}.${owner}`;
}

/** mine: this wallet's blob. other: leave it. legacy: an old unscoped key this wallet may claim once. */
export function slotKind(key: string): "mine" | "other" | "plain" | "legacy" | "closed" {
  if (!key.startsWith("senda.") && !key.startsWith("the-pit.")) return "plain";
  if (PUBLIC.has(key) || key.endsWith(".claim")) return "plain";
  if (!owner) return "plain";
  const tail = walletTail(key);
  if (tail === owner) return "mine";
  if (looksLikeWallet(tail)) return "other";
  return "legacy";
}

/**
 * The old unscoped blob belongs to the first wallet that opens this browser.
 * A later wallet does not receive it.
 */
export function claimBlob(legacyKey: string): string | null {
  if (!owner) return null;
  const bag = rawBag();
  if (!bag) return null;
  return claimFor(owner, legacyKey, bag);
}

export function writeBlob(legacyKey: string, value: string) {
  if (!owner || typeof localStorage === "undefined") return;
  localStorage.setItem(`${legacyKey}.${owner}`, value);
}

const SCREEN = [
  "senda.market.order",
  "senda.tape.watch",
  "senda.kalshi.watchlist.v1",
  "senda.pred.pair.v1",
  "senda.tape.v1",
  "senda.holdings.v1",
  "senda.twap.v1",
  "senda.jup.card",
  "senda.cardfund.v2",
  "senda.fills.v1",
  "senda.acts.v1",
  "senda.intent.v1",
];

type Bag = {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
};

/** First account takes the unlabeled lists. A later account does not. */
export function claimFor(next: string, legacyKey: string, bag: Bag): string | null {
  const scoped = `${legacyKey}.${next}`;
  const have = bag.get(scoped);
  if (have != null) return have;
  const claimKey = `${legacyKey}.claim`;
  const claim = bag.get(claimKey);
  if (claim && claim !== next) return null;
  const legacy = bag.get(legacyKey);
  if (legacy == null) return null;
  bag.set(claimKey, next);
  bag.set(scoped, legacy);
  bag.remove(legacyKey);
  return legacy;
}

function rawBag(): Bag | null {
  const raw = (globalThis as { __sendaRaw?: Bag }).__sendaRaw;
  if (raw) return raw;
  if (typeof localStorage === "undefined") return null;
  return {
    get: (key) => localStorage.getItem(key),
    set: (key, value) => localStorage.setItem(key, value),
    remove: (key) => localStorage.removeItem(key),
  };
}

export function claimScreen(next: string) {
  const bag = rawBag();
  if (!next || !bag) return;
  bindDesk(next);
  for (const key of SCREEN) claimFor(next, key, bag);
}