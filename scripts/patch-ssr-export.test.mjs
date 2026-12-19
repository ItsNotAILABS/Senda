import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("./patch-ssr-export.mjs", import.meta.url));
const assets = ["pglite.data", "pglite.wasm", "initdb.wasm"];
const prefix = [
  'const testString = "ssr_exports as s";',
  'const server_exports = { getServerFnById: () => "real metadata" };',
  'const server_default = { fetch(...args) { return { args, receiver: this }; } };',
  'const extra = 1; export { extra as other };',
].join("\n") + "\n";
const suffix = "server_default as default, server_exports as t";
function run(cwd) { return execFileSync(process.execPath, [script], { cwd, encoding: "utf8", stdio: "pipe" }); }
async function fixture(t, spec, sep="\n") {
  const cwd = await mkdtemp(join(tmpdir(), "senda-ssr-fixture-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const dir = join(cwd, ".vercel/output/functions/__server.func");
  const libs = join(dir, "_libs");
  const ssr = join(dir, "_ssr", "ssr.mjs");
  const ssr2 = join(dir, "_ssr", "ssr2.mjs");
  const data = join(cwd, "node_modules/@electric-sql/pglite/dist");
  await Promise.all([mkdir(libs,{recursive:true}),mkdir(data,{recursive:true}),mkdir(join(dir,"_ssr"),{recursive:true})]);
  const original = (prefix + spec + "\n").replaceAll("\n",sep);
  await writeFile(ssr,original);
  await writeFile(ssr2,'import { c as __exportAll$1 } from "./ssr.mjs";\nexport const smoke = __exportAll$1({});\n');
  for (const n of assets) await writeFile(join(data,n),n);
  return {cwd,libs,ssr,ssr2,original};
}
function verify(output) {
  assert.match(output,/const senda_ssr_compat = \{ fetch: \(\.\.\.args\) => server_default\.fetch\(\.\.\.args\), t: server_exports \};\r?\nexport/);
  assert.match(output,/server_default as default/); assert.match(output,/server_exports as t/);
  assert.match(output,/senda_ssr_compat\s+as\s+s/); assert.match(output,/testString = "ssr_exports as s"/);
}
for (const [name,binding,sep] of [["fresh","ssr_exports","\n"],["previous","server_default","\r\n"]]) {
  test(`${name}: wrapper forwards all arguments with real receiver, metadata and exports preserved, rerun byte-exact`,async t=>{
    const f=await fixture(t,`export {\n  ${binding} as s,\n  ${suffix},\n};`,sep);
    assert.match(run(f.cwd),/wrapped export s/);
    const first=await readFile(f.ssr,"utf8"); verify(first);
    const ssr2=await readFile(f.ssr2,"utf8");
    assert.match(ssr2,/function __exportAll\$1/);assert.doesNotMatch(ssr2,/from "\.\/ssr\.mjs"/);
    for(const n of assets)assert.equal(await readFile(join(f.libs,n),"utf8"),n);
    const mod=await import(pathToFileURL(f.ssr));
    const args=[new Request("https://example.test"),{test:true}];
    assert.deepEqual(mod.s.fetch(...args).args,args);
    assert.equal(mod.s.fetch().receiver,mod.default);
    assert.equal(mod.s.t,mod.t); assert.equal(mod.s.t.getServerFnById(),"real metadata");
    assert.equal(mod.other,1);
    assert.match(run(f.cwd),/already wraps fetch and server exports/);
    assert.equal(await readFile(f.ssr,"utf8"),first);
    assert.equal(await readFile(f.ssr2,"utf8"),ssr2);
  });
}
for (const [name,tail] of [
  ["unknown s",`export { unexpected as s, ${suffix} };`],
  ["unknown t","export { server_default as s, server_default as default, unknown as t };"],
  ["unknown default","export { server_default as s, unknown as default, server_exports as t };"],
  ["duplicate s",`export { server_default as s, ssr_exports as s, ${suffix} };`],
  ["missing s",`export { ${suffix} };`],
  ["nonfinal",`export { server_default as s, ${suffix} };\nconst afterExport = 1;`],
  ["untrusted prior wrapper",`export { senda_ssr_compat as s, ${suffix} };`],
]) {
  test(`${name}: isolate fails without touching the bundle or WASM`,async t=>{
    const f=await fixture(t,tail);
    assert.throws(()=>run(f.cwd),e=>e.status===1&&String(e.stderr).includes("unexpected final SSR export shape"));
    assert.equal(await readFile(f.ssr,"utf8"),f.original);
    assert.match(await readFile(f.ssr2,"utf8"),/from "\.\/ssr\.mjs"/);
    for(const n of assets) await assert.rejects(readFile(join(f.libs,n)),{code:"ENOENT"});
  });
}
