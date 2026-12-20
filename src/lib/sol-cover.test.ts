import assert from "node:assert/strict";
import test from "node:test";
import { solCovers, solForUsd } from "./sol-cover.ts";

test("SOL opens the login only when the dollars landed", () => {
  const price = 150;
  const sol = solForUsd(5, price);
  assert.ok(sol >= 5 / price);
  const lamports = BigInt(Math.round(sol * 1_000_000_000));
  assert.equal(solCovers(lamports, price, 5), true);
  assert.equal(solCovers(lamports, price, 20), false);
  assert.equal(solCovers(0n, price, 5), false);
});
