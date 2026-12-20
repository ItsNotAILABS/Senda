/** A name on a wallet that signed in. Agents pay the tag. The address stays the account. */

const KEY = "senda.tags.v1";

type Seat = { address: string; tag: string };
type Book = { tag: string; accounts: Seat[] };

function bag(): Record<string, Book> {
  if (typeof localStorage === "undefined") return {};
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, Book>;
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function write(rows: Record<string, Book>) {
  localStorage.setItem(KEY, JSON.stringify(rows));
}

export function cleanTag(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 16);
}

export function readTag(owner: string): string {
  if (owner.length < 32) return "";
  return bag()[owner]?.tag || "";
}

export function readSeats(owner: string): Seat[] {
  if (owner.length < 32) return [];
  return bag()[owner]?.accounts || [];
}

function taken(tag: string, except: string): boolean {
  const want = cleanTag(tag);
  if (!want) return false;
  for (const [owner, book] of Object.entries(bag())) {
    if (owner !== except && book.tag === want) return true;
    if (book.accounts.some((row) => row.tag === want && row.address !== except)) return true;
  }
  return false;
}

export function setTag(owner: string, raw: string): { ok: boolean; tag: string; error?: string } {
  const tag = cleanTag(raw);
  if (owner.length < 32) return { ok: false, tag: "", error: "Sign in with the wallet first." };
  if (tag.length < 2) return { ok: false, tag, error: "A tag is at least two letters." };
  if (taken(tag, owner)) return { ok: false, tag, error: "That tag is already on another account." };
  const rows = bag();
  const book = rows[owner] || { tag: "", accounts: [] };
  book.tag = tag;
  rows[owner] = book;
  write(rows);
  return { ok: true, tag };
}

export function tieAccount(owner: string, address: string, raw: string): { ok: boolean; error?: string } {
  const tag = cleanTag(raw);
  if (owner.length < 32 || address.length < 32) return { ok: false, error: "That account is not tied to a wallet." };
  if (tag.length < 2) return { ok: false, error: "A tag is at least two letters." };
  if (taken(tag, address)) return { ok: false, error: "That tag is already on another account." };
  const rows = bag();
  const book = rows[owner] || { tag: "", accounts: [] };
  book.accounts = [{ address, tag }, ...book.accounts.filter((row) => row.address !== address)].slice(0, 12);
  rows[owner] = book;
  write(rows);
  return { ok: true };
}

/** @tag, a seat on the signing wallet, or the wallet itself. */
export function resolveTag(raw: string): string {
  const tag = cleanTag(raw);
  if (!tag) return "";
  for (const [owner, book] of Object.entries(bag())) {
    if (book.tag === tag) return owner;
    const seat = book.accounts.find((row) => row.tag === tag);
    if (seat) return seat.address;
  }
  return "";
}
