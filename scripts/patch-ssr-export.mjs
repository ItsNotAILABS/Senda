/**
 * Nitro's Vercel chunk split breaks the server two ways, and every request
 * then returns {"error":true,"status":500,"unhandled":true}:
 * 1. `_ssr/ssr.mjs` exports `ssr_exports`, which was never defined.
 *    The renderer loads that generated export alias as the server. Point it at
 *    `server_default`, which is the real fetch handler.
 * 2. `ssr2.mjs` imports `__exportAll` from `ssr.mjs` while `ssr.mjs` imports
 *    `ssr2.mjs`, so the helper is still unset. Inline it.
 * Also copy the PGLite wasm next to the bundle. The server looks for it there.
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const func = ".vercel/output/functions/__server.func";
const dir = join(func, "_ssr");
const ssrPath = join(dir, "ssr.mjs");
const ssr2Path = join(dir, "ssr2.mjs");

const helper = `function __exportAll$1(all, no_symbols) {
	let target = {};
	for (var name in all) Object.defineProperty(target, name, { get: all[name], enumerable: true });
	if (!no_symbols) Object.defineProperty(target, Symbol.toStringTag, { value: "Module" });
	return target;
}
`;

const renderer = await readFile(join(func, "_chunks", "ssr-renderer.mjs"), "utf8");
const loaders = [...renderer.matchAll(/import\(["']\.\.\/_ssr\/ssr\.mjs["']\)\.then\(\((\w+)\)\s*=>\s*\1\.([A-Za-z_]\w*)\)/g)];
if (loaders.length !== 1) throw new Error("[patch-ssr] renderer SSR export alias was not unambiguous");
const alias = loaders[0][2];
let ssr = await readFile(ssrPath, "utf8");
const ssrBefore = ssr;
const bad = new RegExp(`\\bssr_exports as ${alias}(?=[,\\s}])`, "g");
const good = new RegExp(`\\bserver_default as ${alias}(?=[,\\s}])`, "g");
if ([...ssr.matchAll(bad)].length === 1) {
  ssr = ssr.replace(bad, `server_default as ${alias}`);
} else if ([...ssr.matchAll(good)].length !== 1) {
  throw new Error("[patch-ssr] expected SSR renderer binding was not found");
}

let ssr2 = await readFile(ssr2Path, "utf8");
const ssr2Before = ssr2;
const cycle = /^import \{ [\w$]+ as __exportAll\$1 \} from "\.\/ssr\.mjs";[^\S\r\n]*\r?\n/m;
if (cycle.test(ssr2)) {
  ssr2 = ssr2.replace(cycle, helper);
} else if (ssr2.includes("__exportAll$1") && !ssr2.includes("function __exportAll$1")) {
  throw new Error("[patch-ssr] unexpected __exportAll dependency in SSR chunk");
}
if (ssr !== ssrBefore) await writeFile(ssrPath, ssr);
if (ssr2 !== ssr2Before) await writeFile(ssr2Path, ssr2);
console.log(`[patch-ssr] verified renderer export ${alias} and companion chunk`);

const dataSrc = "node_modules/@electric-sql/pglite/dist";
const dataDest = ".vercel/output/functions/__server.func/_libs";
for (const name of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
  await copyFile(join(dataSrc, name), join(dataDest, name));
}
console.log("[patch-ssr] copied pglite wasm next to the server bundle");
