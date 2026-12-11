import assert from "node:assert/strict";
import test from "node:test";
import { activeSeat, mergeSeats, userStopped } from "./account-book.ts";

test("a live wallet and a linked address both stay, and the chosen one signs", () => {
  const seats = mergeSeats(
    [
      { label: "Phantom", address: "SECOND", kind: "phantom" },
      { label: "Phantom", address: "LIVE", kind: "phantom" },
    ],
    [{ name: "Phantom", address: "LIVE", chain: "solana" }],
  );
  assert.equal(seats.length, 2);
  assert.equal(seats.find((row) => row.address === "LIVE")?.live, true);
  assert.equal(activeSeat(seats, "SECOND")?.address, "SECOND");
  assert.equal(activeSeat(seats, "")?.address, "LIVE");
  assert.equal(userStopped("User rejected the request."), true);
  assert.equal(userStopped("The chain rejected this before your wallet was asked to sign."), false);
});
