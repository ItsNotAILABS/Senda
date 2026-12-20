/** Same three verdicts as orb-links, on records this phone already keeps. Not the source tree. */

import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

const INDEX = "senda.desk.links.v1";
const KEY = "senda.desk.linkkey";

type Row = { size: number; sha256: string; link: string };
type Book = Record<string, Row>;

export type DeskVerdict = "FIRST" | "FRESH" | "STALE" | "MISSING";

function load(): Book {
  if (typeof localStorage === "undefined") return {};
  try {
    const parsed = JSON.parse(localStorage.getItem(INDEX) || "{}") as Book;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function save(book: Book) {
  localStorage.setItem(INDEX, JSON.stringify(book));
}

function secret(): Uint8Array {
  let hex = localStorage.getItem(KEY) || "";
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    hex = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
    localStorage.setItem(KEY, hex);
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function digest(text: string): string {
  return bytesToHex(sha256(new TextEncoder().encode(text)));
}

function token(path: string): string {
  return bytesToHex(hmac(sha256, secret(), new TextEncoder().encode(path))).slice(0, 32);
}

/** Compare this body to the last read, then store this body as the last read. */
export function look(path: string, body: string): DeskVerdict {
  if (typeof localStorage === "undefined") return "FIRST";
  const book = load();
  const prev = book[path];
  book[path] = { size: body.length, sha256: digest(body), link: token(path) };
  save(book);
  if (!prev) return "FIRST";
  return prev.sha256 === book[path].sha256 ? "FRESH" : "STALE";
}

export function missing(path: string): DeskVerdict {
  if (typeof localStorage === "undefined") return "MISSING";
  const book = load();
  if (!book[path]) return "MISSING";
  delete book[path];
  save(book);
  return "MISSING";
}
