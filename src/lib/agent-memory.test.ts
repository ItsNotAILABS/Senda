import assert from "node:assert/strict";
import test from "node:test";
import { bindDesk } from "./desk-bind.ts";
import { recall, recentMemories, remember } from "./agent-memory.ts";

const bag = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => (bag.has(key) ? bag.get(key)! : null),
  setItem: (key: string, value: string) => {
    bag.set(key, value);
  },
  removeItem: (key: string) => {
    bag.delete(key);
  },
  clear: () => bag.clear(),
  key: () => null,
  length: 0,
};

const row = { at: "2026-12-19", symbol: "SOL", side: "buy" as const, usd: 25, premium: -0.04, change24h: 0.01, drawdown: 0.04 };

test("a second wallet does not read the first wallet's tape", () => {
  bag.clear();
  bindDesk("WalletAaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  remember(row);
  assert.equal(recentMemories().length, 1);
  bindDesk("WalletBbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
  assert.equal(recentMemories().length, 0);
  assert.equal(recall({ premium: -0.04, change24h: 0.01, drawdown: 0.04, side: "buy" }).length, 0);
  bindDesk("");
  remember(row);
  assert.equal(recentMemories().length, 0);
});
