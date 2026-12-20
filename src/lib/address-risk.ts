/** A lookalike is the address attack on Solana. The ends match an address you use. The middle does not. */

const BOOK = "senda.payees.v1";

function readList(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const rows = JSON.parse(raw) as unknown;
    return Array.isArray(rows) ? rows.filter((row): row is string => typeof row === "string" && row.length >= 32) : [];
  } catch {
    return [];
  }
}

/** Addresses this browser has paid, plus the wallets already linked. */
export function knownPayees(): string[] {
  if (typeof localStorage === "undefined") return [];
  const out = readList(localStorage.getItem(BOOK));
  try {
    const wallet = JSON.parse(localStorage.getItem("senda.wallet.v2") || "null") as {
      links?: { address?: string }[];
      senda?: { pubkey?: string } | null;
    } | null;
    for (const link of wallet?.links ?? []) if (link.address && link.address.length >= 32) out.push(link.address);
    if (wallet?.senda?.pubkey) out.push(wallet.senda.pubkey);
  } catch {
    /* The book of past payees still stands. */
  }
  return [...new Set(out)];
}

export function rememberPayee(address: string) {
  if (typeof localStorage === "undefined") return;
  const dest = address.trim();
  if (dest.length < 32) return;
  const next = [dest, ...knownPayees().filter((row) => row !== dest)].slice(0, 40);
  localStorage.setItem(BOOK, JSON.stringify(next));
}

export function addressRisk(to: string, known = knownPayees()): { stop: boolean; line: string } {
  const dest = to.replace(/\s+/g, "");
  if (dest.length < 32) return { stop: true, line: "Paste the full address." };
  if (known.includes(dest)) return { stop: false, line: "Used before." };
  const head = dest.slice(0, 4);
  const tail = dest.slice(-4);
  const twin = known.find((row) => row !== dest && row.slice(0, 4) === head && row.slice(-4) === tail);
  if (twin) {
    return { stop: true, line: `Lookalike. ${head}…${tail} matches an address already used here. This is not that address.` };
  }
  return { stop: false, line: "First time. Read the whole address, not just the ends." };
}
