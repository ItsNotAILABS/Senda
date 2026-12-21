import assert from "node:assert/strict";
import test from "node:test";
import { bearerLink, bearerToken, makeBearer, openBearer, readBearer } from "./bear-link.ts";

test("a SENDAPrivate bearer round-trips through the path", () => {
  const bearer = makeBearer();
  const link = bearerLink(bearer.secret, "North desk");
  assert.ok(link.startsWith("/c/"));
  assert.equal(link.includes("#"), false);
  assert.equal(link.includes("?"), false);
  const opened = openBearer(link);
  assert.equal(opened?.address, bearer.address);
  assert.equal(opened?.label, "North desk");
});

test("a token, a link, and a hash open the same bearer", () => {
  const bearer = makeBearer();
  const token = bearerToken(bearer.secret, "Seat");
  assert.equal(openBearer(token)?.address, bearer.address);
  assert.equal(openBearer(`https://senda.example/private#${token}`)?.label, "Seat");
  assert.equal(openBearer(bearerLink(bearer.secret))?.address, bearer.address);
});

test("a memo in the hash is not a bearer", () => {
  assert.equal(readBearer("#hello-memo"), null);
});

test("a sealed picture is not a bearer and does not become an address", () => {
  assert.equal(openBearer("vl1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(openBearer("vt1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(openBearer("/c/vl1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(readBearer("#vt1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(openBearer("w1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(openBearer("p1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
  assert.equal(openBearer("r1.AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8"), null);
});

