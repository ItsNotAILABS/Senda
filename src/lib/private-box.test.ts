import assert from "node:assert/strict";
import test from "node:test";
import { migrateEnvelope, openBytes, sealBytes, sealWalletKey } from "./private-box.ts";

const pass = "correct horse battery";
const secret = new TextEncoder().encode("wallet-secret-does-not-change");

test("a wallet key opens only when both halves match", async () => {
  const box = await sealWalletKey(secret, pass);
  assert.equal(box.v, 2);
  const opened = await openBytes(box, pass);
  assert.equal(new TextDecoder().decode(opened), new TextDecoder().decode(secret));
  const kem = Uint8Array.from(Uint8Array.from(atob(box.kem || ""), (c) => c.charCodeAt(0)));
  kem[0] ^= 1;
  let broken = "";
  for (const b of kem) broken += String.fromCharCode(b);
  await assert.rejects(() => openBytes({ ...box, kem: btoa(broken) }, pass));
  const eph = Uint8Array.from(atob(box.eph || ""), (c) => c.charCodeAt(0));
  eph[0] ^= 1;
  let brokenEph = "";
  for (const b of eph) brokenEph += String.fromCharCode(b);
  await assert.rejects(() => openBytes({ ...box, eph: btoa(brokenEph) }, pass));
});

test("a v3 box migrates to v2 and the secret is the same", async () => {
  const older = await sealBytes(secret, pass);
  assert.equal(older.v, 3);
  const next = await migrateEnvelope(older, pass);
  assert.equal(next.v, 2);
  const opened = await openBytes(next, pass);
  assert.equal(new TextDecoder().decode(opened), new TextDecoder().decode(secret));
  const still = await openBytes(older, pass);
  assert.equal(new TextDecoder().decode(still), new TextDecoder().decode(secret));
});
