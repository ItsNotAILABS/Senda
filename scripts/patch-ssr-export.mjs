/**
 * Nitro's Vercel chunk split breaks the server two ways, and every request
 * then returns {"error":true,"status":500,"unhandled":true}:
 * 1. `_ssr/ssr.mjs` exports `ssr_exports`, which was never defined.
 *    The renderer loads that export (`n.s`) for both fetch and metadata.
 *    Expose the real fetch handler and the generated server exports together.
 * 2. `ssr2.mjs` imports `__exportAll` from `ssr.mjs` while `ssr.mjs` imports
 *    `ssr2.mjs`, so the helper is still unset. Inline it.
 * Also copy the PGLite wasm next to the bundle. The server looks for it there.
 */
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const dir = ".vercel/output/functions/__server.func/_ssr";
const ssrPath = join(dir, "ssr.mjs");
const ssr2Path = join(dir, "ssr2.mjs");

const helper = `function __exportAll$1(all, no_symbols) {
	let target = {};
	for (var name in all) Object.defineProperty(target, name, { get: all[name], enumerable: true });
	if (!no_symbols) Object.defineProperty(target, Symbol.toStringTag, { value: "Module" });
	return target;
}
`;

const ssrCompat =
  "const senda_ssr_compat = { fetch: (...args) => server_default.fetch(...args), t: server_exports };";

function patchSsrExport(source) {
  // Match only the final generated ESM export, never a re-export, comment or string.
  const block = /^([ \t]*)export[ \t]+\{([^{}]+)\}[ \t]*;[ \t]*(?:\r?\n[ \t]*)*$(?![\s\S])/m.exec(source);
  const unexpected = () => {
    throw new Error("[patch-ssr] unexpected final SSR export shape; refusing to guess");
  };
  if (!block) unexpected();

  const members = block[2].split(",");
  const exports = new Map();
  for (const [index, member] of members.entries()) {
    if (index === members.length - 1 && !member.trim()) continue;
    const specifier = /^\s*([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?\s*$/.exec(member);
    if (!specifier) unexpected();
    const [, local, explicitName] = specifier;
    const name = explicitName ?? local;
    if (exports.has(name)) unexpected();
    exports.set(name, { index, local });
  }

  const s = exports.get("s");
  if (
    exports.get("default")?.local !== "server_default" ||
    exports.get("t")?.local !== "server_exports" ||
    !s || !["ssr_exports", "server_default", "senda_ssr_compat"].includes(s.local)
  ) unexpected();

  const prefix = source.slice(0, block.index);
  const eol = (prefix.match(/\r?\n$/) ?? block[0].match(/\r?\n/) ?? ["\n"])[0];
  const definition = block[1] + ssrCompat + eol;
  const compatName = /\bsenda_ssr_compat\b/;
  if (s.local === "senda_ssr_compat") {
    if (!prefix.endsWith(definition) || compatName.test(prefix.slice(0, -definition.length))) unexpected();
    return source;
  }
  if (compatName.test(prefix) || members.some((member) => compatName.test(member))) unexpected();

  members[s.index] = members[s.index].replace(s.local, "senda_ssr_compat");
  const membersStart = block[0].indexOf("{") + 1;
  const declaration =
    block[0].slice(0, membersStart) + members.join(",") +
    block[0].slice(membersStart + block[2].length);
  return prefix + definition + declaration;
}

const ssr = await readFile(ssrPath, "utf8");
const patchedSsr = patchSsrExport(ssr);
if (patchedSsr !== ssr) {
  await writeFile(ssrPath, patchedSsr);
  console.log("[patch-ssr] wrapped export s with fetch and server exports");
} else {
  console.log("[patch-ssr] export s already wraps fetch and server exports");
}

let ssr2 = await readFile(ssr2Path, "utf8");
const cycle = 'import { c as __exportAll$1 } from "./ssr.mjs";\n';
if (ssr2.includes(cycle)) {
  ssr2 = ssr2.replace(cycle, helper);
  await writeFile(ssr2Path, ssr2);
  console.log("[patch-ssr] inlined __exportAll so ssr2 no longer imports ssr");
} else if (ssr2.includes("function __exportAll$1")) {
  console.log("[patch-ssr] cycle already broken");
} else {
  console.error("[patch-ssr] ssr2.mjs did not have the expected import");
  process.exit(1);
}

const dataSrc = "node_modules/@electric-sql/pglite/dist";
const dataDest = ".vercel/output/functions/__server.func/_libs";
for (const name of ["pglite.data", "pglite.wasm", "initdb.wasm"]) {
  await copyFile(join(dataSrc, name), join(dataDest, name));
}
console.log("[patch-ssr] copied pglite wasm next to the server bundle");
