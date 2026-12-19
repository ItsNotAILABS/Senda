import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { PROFILE_MOTIONS, profileMotionFor } from "../src/lib/profile-motion.ts";

test("motion choices use unique local posters and reject unregistered media", () => {
  assert.equal(new Set(PROFILE_MOTIONS.map((motion) => motion.poster)).size, 3);
  for (const motion of PROFILE_MOTIONS) assert.equal(profileMotionFor(motion.poster), motion);
  for (const src of ["https://example.com/movie.mp4", "data:image/png,image", "/markets/long.jpg", "/profile-motion/ultraviolet.webp?x", "/profile-motion/solar-flare.mp4"])
    assert.equal(profileMotionFor(src), undefined);
});

test("every shipped poster and loop has the advertised media container", async () => {
  for (const {poster, video} of PROFILE_MOTIONS) {
    const webp = await readFile(new URL("../public" + poster, import.meta.url));
    assert.equal(webp.toString("ascii", 8, 12), "WEBP");
    const mp4 = await readFile(new URL("../public" + video, import.meta.url));
    assert.equal(mp4.toString("ascii", 4, 8), "ftyp");
    assert.ok(mp4.length < 500_000);
  }
});
