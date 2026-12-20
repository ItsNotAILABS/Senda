import assert from "node:assert/strict";
import test from "node:test";
import { waves } from "./sealevel.ts";

test("two transfers that do not share an account run together", () => {
  const batch = [
    { id: "a", read: [], write: ["alice", "bob"] },
    { id: "b", read: [], write: ["cara", "dan"] },
    { id: "c", read: ["bob"], write: ["erin"] },
  ];
  const ran = waves(batch);
  assert.equal(ran.length, 2);
  assert.deepEqual(ran[0].map((row) => row.id), ["a", "b"]);
  assert.deepEqual(ran[1].map((row) => row.id), ["c"]);
});
