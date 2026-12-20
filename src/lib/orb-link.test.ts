import assert from "node:assert/strict";
import test from "node:test";
import { readVerdict, resolveOrb } from "./orb-link.ts";

test("the script line is the verdict", () => {
  assert.deepEqual(readVerdict("EXACT src/routes/__root.tsx STALE link=b830626065bbda634c71d2a542441fec"), {
    path: "src/routes/__root.tsx",
    verdict: "STALE",
    link: "b830626065bbda634c71d2a542441fec",
  });
  assert.equal(readVerdict("EXACT scratch.txt MISSING (was 65 bytes)").verdict, "MISSING");
  assert.equal(readVerdict("UNKNOWN src/lib/desk-links.ts").verdict, "UNKNOWN");
  assert.equal(readVerdict("EXACT README.md FRESH link=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").verdict, "FRESH");
});

test("resolve_link.py is the call", async () => {
  const hit = await resolveOrb({ path: "src/routes/__root.tsx" });
  assert.equal(hit.engine, "orb-links");
  assert.equal(hit.path, "src/routes/__root.tsx");
  assert.equal(hit.verdict, "STALE");
  assert.match(hit.line, /^EXACT src\/routes\/__root\.tsx STALE link=[0-9a-f]{32}$/);
  assert.equal(hit.signs, false);
});
