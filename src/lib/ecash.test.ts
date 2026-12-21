import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { assertEpoch, assertPrivateBook, blind, cannotLink, changeDenoms, emptyBook, epochNow, markSpent, packNote, packPurse, reserve, serialMark, signBlind, splitUsd, unblind, unpackNote, unpackPurse, verify, type MintSecret } from "./ecash.ts";

function mint(): MintSecret {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 1024, publicExponent: 65537 });
  const jwk = privateKey.export({ format: "jwk" }) as { n: string; e: string; d: string };
  const n = Buffer.from(jwk.n, "base64url");
  const e = Buffer.from(jwk.e, "base64url");
  const d = Buffer.from(jwk.d, "base64url");
  return { n: BigInt("0x" + n.toString("hex")).toString(), e: BigInt("0x" + e.toString("hex")).toString(), d: BigInt("0x" + d.toString("hex")).toString() };
}

test("the mint's number cannot be matched to the serial or the spent mark", () => {
  const key = mint();
  const serial = crypto.getRandomValues(new Uint8Array(32));
  const hidden = blind(serial, key);
  assert.equal(cannotLink(hidden.blinded, serial), true);
  assert.equal(cannotLink(BigInt("0x" + [...serial].map((b) => b.toString(16).padStart(2, "0")).join("")), serial), false);
  const sig = unblind(signBlind(hidden.blinded, key), hidden.r, key);
  const note = packNote(serial, 5, epochNow(), sig, key);
  assert.equal(note.includes(hidden.blinded.toString()), false);
  assert.notEqual(serialMark(serial), serialMark(new Uint8Array(32)));
});

test("the mint signs a serial it never sees", () => {
  const key = mint();
  const serial = crypto.getRandomValues(new Uint8Array(32));
  const hidden = blind(serial, key);
  assert.notEqual(hidden.blinded, 0n);
  const sig = unblind(signBlind(hidden.blinded, key), hidden.r, key);
  assert.equal(verify(serial, sig, key), true);
  const forged = new Uint8Array(serial);
  forged[0] ^= 1;
  assert.equal(verify(forged, sig, key), false);
});

test("unbacked, forged, double-spend, and expiry are refused", () => {
  let book = emptyBook();
  assert.throws(() => reserve(book, 4, 5), /Unbacked/);
  book = reserve(book, 10, 5);
  const hash = "ab".repeat(32);
  book = markSpent(book, hash, 5);
  assert.throws(() => markSpent(book, hash, 5), /Already spent/);
  assert.throws(() => markSpent(book, "cd".repeat(64), 5), /Forged/);
  assert.throws(() => markSpent(book, "ab".repeat(16), 5), /not a serial hash/);
  assert.throws(() => assertEpoch(epochNow() - 1, Date.now()), /expired/);
});

test("the book fails if it names a wallet or a payment", () => {
  const book = reserve(emptyBook(), 25, 5);
  assertPrivateBook(book);
  const text = JSON.stringify(book);
  assert.equal(/wallet|payer|receiver|phantom|address/.test(text), false);
  assert.throws(() => assertPrivateBook({ ...book, payer: "A", receiver: "B" } as unknown as typeof book), /field it must not/);
});

test("a packed note round-trips and does not contain a wallet", () => {
  const key = mint();
  const serial = crypto.getRandomValues(new Uint8Array(32));
  const hidden = blind(serial, key);
  const sig = unblind(signBlind(hidden.blinded, key), hidden.r, key);
  const note = packNote(serial, 5, epochNow(), sig, key);
  const opened = unpackNote(note);
  assert.equal(opened?.denom, 5);
  assert.equal(verify(opened!.serial, opened!.sig, key), true);
  assert.equal(note.startsWith("sp1.5."), true);
  assert.equal(/wallet|payer|receiver/.test(note), false);
});

test("splitUsd breaks an amount into notes and refuses zero", () => {
  assert.deepEqual(splitUsd(30), [25, 5]);
  assert.throws(() => splitUsd(0), /That amount is not a note/);
});

test("a purse of two packed notes round-trips", () => {
  const key = mint();
  const notes = [5, 1].map((denom) => {
    const serial = crypto.getRandomValues(new Uint8Array(32));
    const hidden = blind(serial, key);
    const sig = unblind(signBlind(hidden.blinded, key), hidden.r, key);
    return packNote(serial, denom, epochNow(), sig, key);
  });
  const purse = packPurse(notes);
  assert.deepEqual(unpackPurse(purse), notes);
});

test("exact payment makes no change and a short payment sums to the leftover", () => {
  assert.deepEqual(changeDenoms(25, 25), []);
  const change = changeDenoms(25, 7);
  assert.equal(change.reduce((sum, denom) => sum + denom, 0), 18);
});

test("unpackPurse of garbage is null", () => {
  assert.equal(unpackPurse("not-a-purse"), null);
});

test("a swapped note is issued again, so it can be spent, and the book still names no one", () => {
  const hash = "ab".repeat(32);
  const next = "cd".repeat(32);
  let book = reserve(emptyBook(), 25, 25);
  book = markSpent(book, hash, 25);
  book = reserve(book, 25, 10);
  book = reserve(book, 25, 10);
  book = reserve(book, 25, 5);
  book = markSpent(book, next, 10);
  assert.equal(book.issued["10"], 2);
  assert.equal(book.redeemed["25"], 1);
  assert.equal(JSON.stringify(book).includes("wallet"), false);
  assertPrivateBook(book);
});

