import assert from "node:assert/strict";
import { existsSync,readFileSync } from "node:fs";
import { test } from "node:test";
import { walletOrigin, walletPage, phantomWalletBrowse } from "../src/lib/wallet-browse.ts";

const preview = "https://senda-dev-preview-qjgdkyhma-q7qx6fvztq-9008.vercel.app";
const later = "https://senda-dev-preview-a0b1c2d3e-q7qx6fvztq-9008.vercel.app";
const prod = "https://senda.pocketnova.app";
function read(link) {
  assert.ok(link);
  const u = new URL(link);
  assert.equal(u.origin,"https://phantom.com");
  assert.ok(u.pathname.startsWith("/ul/browse/"));
  return { destination: new URL(decodeURIComponent(u.pathname.slice("/ul/browse/".length))), ref:u.searchParams.get("ref") };
}

test("current and subsequent approved preview deployments keep themselves as destination and ref", () => {
  for (const host of [preview,later,prod,"https://www.senda.pocketnova.app"]) {
    const {destination,ref}=read(phantomWalletBrowse(host+"/invest?desk=spot#price"));
    assert.equal(destination.href,host+"/invest?desk=spot#price");
    assert.equal(ref,host);
  }
});

test("unsupported hosts, credentials, nondefault ports, and project lookalikes fail closed", () => {
  for (const origin of ["", "http://localhost:8080", "https://fake.vercel.app", "https://senda-dev-preview.vercel.app", preview+".evil.example", preview.replace("q7qx6fvztq","q7qx6fvztp"), preview.replace("senda-dev","senda-stolen"), preview.replace("https","http"), preview+":9443",prod.replace("://","://alice@"), prod+".evil.example"]) {
    assert.equal(walletOrigin(origin),null,origin);
    assert.equal(phantomWalletBrowse(origin),null,origin);
  }
});

test("alternate targets must stay on the active origin, not production or slash/backslash tricks", () => {
  for (const target of [prod+"/invest", "//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(1)", "https://alice@"+new URL(preview).hostname, "/a\nb"]) {
    assert.equal(walletPage(preview,target),null,target);
  }
});

test("only enumerated view selections and anchors retain correct deep-link escaping", () => {
  const link=phantomWalletBrowse(preview+"/", "/invest?desk=spot&market=PreStocks&lane=solana#chart");
  assert.match(link,/%3Fdesk%3Dspot%26market%3DPreStocks%26lane%3Dsolana%23chart/);
  const {destination,ref}=read(link);
  assert.equal(destination.href,preview+"/invest?desk=spot&market=PreStocks&lane=solana#chart");
  assert.equal(ref,preview);
  const blocked=read(phantomWalletBrowse(preview+"/invest?desk=secret&market=Crypto&market=Spot&q=SOL%20%26%20USDC&secret=abc&key=123#private%20payload")).destination;
  assert.equal(blocked.href,preview+"/invest");
});

test("wallet callback, authentication and private fragments cannot leak into Browse", () => {
  for (const path of ["/wallets/app?data=sealed&nonce=secret", "/wallets/%61pp?data=sealed", "/private#private-key", "/auth/callback?code=abc", "/api/example?token=abc"]) {
    assert.equal(read(phantomWalletBrowse(preview+path)).destination.href,preview+"/wallets");
  }
  const {destination}=read(phantomWalletBrowse(preview+"/invest?desk=spot&nonce=abc&data=sealed&errorMessage=secret&key=leak&secret=leak&__vercel_protection_bypass=p&redirect_link=https://evil.example#access_token=p"));
  assert.equal(destination.href,preview+"/invest?desk=spot");
});

test("all WalletMark image paths are local static files and no longer route through /wallets", () => {
  const src = readFileSync(new URL("../src/components/wallet-mark.tsx",import.meta.url),"utf8");
  const paths=[...src.matchAll(/src: "(\/wallet-marks\/[a-z0-9]+\.(?:svg|png))"/g)].map(m=>m[1]);
  assert.ok(new Set(paths).size>=9);
  for (const file of paths) assert.ok(existsSync(new URL("../public"+file,import.meta.url)),file);
  assert.ok(!src.includes('src: "/wallets/'));
});
