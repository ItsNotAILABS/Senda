import assert from "node:assert/strict";
import test from "node:test";
import { isVaultReturn, readPark, refuseVaultAddress, VAULT_REFUSAL, writePark } from "./vault-park.ts";

const TRADING = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const VAULT = "So11111111111111111111111111111111111111112";

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

test("a park address refuses a swap, and a different wallet does not", () => {
  const store = memory();
  Object.assign(globalThis, { window: { localStorage: store } });
  writePark({ address: VAULT, label: "Vault", trading: TRADING });
  const saved = JSON.parse(store.getItem("senda.vault.park.v1") || "");
  assert.equal(saved.address, VAULT);
  assert.equal(saved.label, "Vault");
  assert.equal(readPark()?.trading, TRADING);
  assert.throws(() => refuseVaultAddress(VAULT), { message: VAULT_REFUSAL });
  assert.doesNotThrow(() => refuseVaultAddress(TRADING));
  assert.equal(isVaultReturn(VAULT, TRADING), true);
  assert.equal(isVaultReturn(VAULT, "11111111111111111111111111111111"), false);
  assert.equal(isVaultReturn(TRADING, VAULT), false);
});
