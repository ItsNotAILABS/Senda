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
 * Before a wallet is bound, the key stays as it is so the desk opens.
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
  if (!owner || typeof localStorage === "undefined") return null;
  const scoped = `${legacyKey}.${owner}`;
  const have = localStorage.getItem(scoped);
  if (have != null) return have;
  const claimKey = `${legacyKey}.claim`;
  const claim = localStorage.getItem(claimKey);
  if (claim && claim !== owner) return null;
  const legacy = localStorage.getItem(legacyKey);
  if (legacy == null) return null;
  localStorage.setItem(claimKey, owner);
  localStorage.setItem(scoped, legacy);
  localStorage.removeItem(legacyKey);
  return legacy;
}

export function writeBlob(legacyKey: string, value: string) {
  if (!owner || typeof localStorage === "undefined") return;
  localStorage.setItem(`${legacyKey}.${owner}`, value);
}