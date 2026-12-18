import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { HOST_BOOK_MISS, hostBook, pickWritable, readHost, resetHostDirForTests, writeHost } from "./host-dir.ts";

test("a directory that cannot be created is skipped", () => {
  const root = mkdtempSync(join(tmpdir(), "senda-host-"));
  const blocker = join(root, "not-a-dir");
  writeFileSync(blocker, "x");
  const bad = join(blocker, "data");
  const good = join(root, "ok");
  assert.equal(pickWritable([bad, good]), good);
  assert.equal(pickWritable([bad]), "");
  assert.equal(pickWritable([""]), "");
  rmSync(root, { recursive: true, force: true });
});

test("a book name cannot be a path, and the error is not a filesystem trace", () => {
  assert.throws(() => hostBook("../wallet.json"), (error: unknown) => {
    assert.ok(error instanceof Error);
    assert.equal(error.message, HOST_BOOK_MISS);
    assert.equal(error.message.includes("/workspace"), false);
    assert.equal(/ENOENT|mkdir/.test(error.message), false);
    return true;
  });
  assert.throws(() => hostBook("/workspace/data/x.json"), /no book/);
});

test("a missing book is empty, and a write that cannot land is not a filesystem trace", async () => {
  const root = mkdtempSync(join(tmpdir(), "senda-book-"));
  const prev = process.env.SENDA_DATA_DIR;
  process.env.SENDA_DATA_DIR = root;
  resetHostDirForTests();
  try {
    assert.equal(await readHost("send-cover-key.json"), null);
    await writeHost("send-cover-key.json", "{\"ok\":1}");
    assert.equal(await readHost("send-cover-key.json"), "{\"ok\":1}");
    rmSync(join(root, "send-cover-key.json"));
    mkdirSync(join(root, "send-cover-key.json"));
    await assert.rejects(writeHost("send-cover-key.json", "x"), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, HOST_BOOK_MISS);
      assert.equal(/ENOENT|EISDIR|\/workspace|mkdir/.test(error.message), false);
      return true;
    });
    await assert.rejects(readHost("send-cover-key.json"), (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal(error.message, HOST_BOOK_MISS);
      return true;
    });
  } finally {
    if (prev === undefined) delete process.env.SENDA_DATA_DIR;
    else process.env.SENDA_DATA_DIR = prev;
    resetHostDirForTests();
    rmSync(root, { recursive: true, force: true });
  }
});
