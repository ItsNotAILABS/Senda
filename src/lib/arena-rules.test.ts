import assert from "node:assert/strict";
import test from "node:test";
import { arenaPath, mediaRefusal, sha256Hex, swapBody } from "./arena-rules.ts";

test("a profile file over the arena cap is refused", () => {
  assert.equal(mediaRefusal("image/png", 100, true), null);
  assert.match(mediaRefusal("image/png", 150 * 1024 + 1, true) || "", /caps/);
  assert.match(mediaRefusal("video/mp4", 1000, true) || "", /avatar/);
  assert.equal(mediaRefusal("video/mp4", 1000, false), null);
  assert.match(mediaRefusal("image/gif", 1, false) || "", /empty/);
});

test("the hash is sha256 and the swap names its own id", () => {
  assert.equal(sha256Hex(new Uint8Array([1, 2, 3])).length, 64);
  const body = JSON.parse(swapBody("usd", "eth", 25, "ord-1", "because")) as { from: string; client_order_id: string; note: string };
  assert.equal(body.from, "USD");
  assert.equal(body.client_order_id, "ord-1");
  assert.equal(body.note, "because");
  assert.equal(arenaPath("/markets"), "https://paper-arena.senda-ai.trade/api/v1/markets");
  assert.throws(() => arenaPath("../wallet"));
});
