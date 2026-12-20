import assert from "node:assert/strict";
import test from "node:test";
import { agentDoor, ask, sense } from "./organism.ts";

test("a path lands on the page that owns it", () => {
  assert.equal(sense("/vault/loans").id, "loans");
  assert.equal(sense("/agents/build").id, "studio");
  assert.equal(sense("/nope").id, "home");
});

test("a sentence finds a real page and nothing else", () => {
  assert.equal(ask("take me to the ledger")?.path, "/ledger");
  assert.equal(ask("show the contracts")?.path, "/contracts");
  assert.equal(ask(""), null);
});

test("a trading agent goes to the book, not to a page that does not exist", () => {
  assert.equal(agentDoor(["tape", "trade"]).path, "/invest");
  assert.equal(agentDoor(["wire"]).path, "/wire");
  assert.equal(agentDoor(["chain"]).path, "/ledger");
});
