import assert from "node:assert/strict";
import test from "node:test";
import { routeAfterJupiter } from "./sol-sign.ts";

test("a Jupiter build failure can try DFlow, and a refusal or a safety stop cannot", () => {
  assert.equal(routeAfterJupiter("Jupiter did not build a transaction."), "dflow");
  assert.equal(routeAfterJupiter("The chain rejected this before your wallet was asked to sign."), "dflow");
  assert.equal(routeAfterJupiter("User rejected the request."), "stop");
  assert.equal(routeAfterJupiter("That is about $40. Your send cap is $25. Raise it on Your money."), "stop");
  assert.equal(routeAfterJupiter("Price impact is 8.00%. Above the 5% cap."), "stop");
});
