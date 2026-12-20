/** The wallet is the tenant. An empty owner reads nothing and writes nothing. */

let owner = "";

export function bindDesk(next: string) {
  owner = next.trim();
}

export function deskOwner(): string {
  return owner;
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
