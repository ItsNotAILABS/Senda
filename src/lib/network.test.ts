import assert from "node:assert/strict";
import test from "node:test";
import { networkMap, planeOf, routeWho } from "./network.ts";

function clabe(): string {
  const body = "03218000011835971";
  const weights = [3, 7, 1];
  let sum = 0;
  for (let i = 0; i < 17; i += 1) sum += Number(body[i]) * weights[i % 3];
  return body + String((10 - (sum % 10)) % 10);
}

test("the directory is the rails that already clear", () => {
  const map = networkMap();
  const ids = map.map((row) => row.id);
  assert.ok(ids.includes("wallet"));
  assert.ok(ids.includes("app-venmo"));
  assert.ok(ids.includes("mx-spei"));
  assert.ok(ids.includes("br-pix"));
  assert.ok(ids.includes("notes"));
  assert.equal(map.find((row) => row.id === "app-venmo")?.signs, "base");
  assert.equal(map.find((row) => row.id === "mx-spei")?.signs, "phantom");
});

test("a wallet, a cashtag, a CLABE, and an email each land on a real rail", () => {
  const wallet = routeWho("FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA");
  assert.equal(wallet[0]?.rail, "phantom");
  assert.equal(wallet[0]?.address, "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA");

  const cash = routeWho("$alexsmith");
  assert.deepEqual(cash.map((row) => row.platform), ["cashapp", "chime"]);

  const spei = routeWho(clabe());
  assert.equal(spei[0]?.corridor, "mx-spei");
  assert.equal(spei[0]?.account?.clabe?.length, 18);

  const mail = routeWho("alex@example.com");
  assert.deepEqual(mail.map((row) => row.id), ["app-zelle", "br-pix"]);

  const upi = routeWho("alex@okaxis");
  assert.equal(upi[0]?.platform, "upi");

  assert.equal(routeWho("ckUSDC")[0]?.rail, "icp");
  assert.equal(routeWho("ckUSDC")[0]?.signs, false);
  assert.equal(routeWho("bridge:solana:base")[0]?.rail, "bridge");
  assert.equal(routeWho("bridge:solana:bnb")[0]?.signs, false);
  assert.equal(routeWho("card:solcard")[0]?.rail, "cards");
  assert.equal(routeWho("card:pintopay")[0]?.signs, false);
  assert.equal(routeWho("card:nope").length, 0);
  assert.equal(routeWho("JUP")[0]?.rail, "phantom");
  assert.match(routeWho("JUP")[0]?.why || "", /Phantom/);
  assert.equal(planeOf("cli"), "Sign");
  assert.equal(planeOf("cards"), "Cards");
  assert.ok(networkMap().some((row) => row.id === "cli"));
  assert.equal(routeWho("").length, 0);
});
