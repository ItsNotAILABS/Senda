import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

const runtimeFiles = [
  "src/lib/jup-tape.ts",
  "src/lib/hold-marks.ts",
  "src/lib/chain-tape.ts",
  "src/lib/world-book.ts",
  "src/lib/pools/read.ts",
  "src/lib/table-pot.ts",
  "mcp/tools.mjs",
];

test("runtime market data and MCP read tools use the current Jupiter host", () => {
  for (const path of runtimeFiles) {
    const body = read(path);
    assert.equal(body.includes("lite-api.jup.ag"), false, path + " uses the retired Lite host");
  }
});

test("the wallet signer stays the signer and the research panels do not call it", () => {
  const signer = read("src/lib/jup-sign.ts");
  assert.match(signer, /export async function signRoute/);
  const route = read("src/routes/invest/safety.tsx");
  assert.match(route, /JupiterV2PreviewPanel/);
  assert.match(route, /TokenSafetyPanel/);
  assert.ok(!route.includes("signRoute("));
});

test("read-only preview cannot sign or broadcast", () => {
  const preview = read("src/lib/jupiter-v2-preview.ts");
  assert.match(preview, /https:\/\/api\.jup\.ag\/swap\/v2\/order/);
  assert.match(preview, /SENDA_JUPITER_API_KEY/);
  assert.ok(!preview.includes("taker:data."));
  for (const path of ["src/lib/jupiter-v2-preview.ts", "src/lib/token-safety.ts"]) {
    const source = read(path);
    for (const marker of ["sendTransaction(", "signTransaction(", "sendRawTransaction(", "signAndSendTransaction("]) {
      assert.equal(source.includes(marker), false, path + " contains " + marker);
    }
  }
});
