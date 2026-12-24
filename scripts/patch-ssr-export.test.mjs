import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./patch-ssr-export.mjs", import.meta.url));

function fixture(t, alias, perCompanion="", rendererCount=1) {
  const cwd = mkdtempSync(join(tmpdir(),"senda-ssr-patch-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const func=join(cwd,".vercel/output/functions/__server.func");
  for (const d of ["_ssr","_libs","_chunks"]) mkdirSync(join(func,d),{recursive:true});
  const assets=join(cwd,"node_modules/@electric-sql/pglite/dist");
  mkdirSync(assets,{recursive:true});
  for (const name of ["pglite.data","pglite.wasm","initdb.wasm"]) writeFileSync(join(assets,name),name);
  const paths={ssr:join(func,"_ssr/ssr.mjs"),companion:join(func,"_ssr/ssr2.mjs"),pglite:join(func,"_libs/pglite.wasm")};
  const start=`export { ssr_exports as ${alias}, getResponse as r, server_default as default };`;
  writeFileSync(paths.ssr,start); writeFileSync(paths.companion,perCompanion);
  writeFileSync(join(func,"_chunks/ssr-renderer.mjs"),`import("../_ssr/ssr.mjs").then((n) => n.${alias});\n`.repeat(rendererCount));
  return { paths,start,run:()=>spawnSync(process.execPath,[script],{cwd,encoding:"utf8"}) };
}
test("reads generated alias and preserves unrelated request handler exports; copies resources; idempotent",t=>{
  const f=fixture(t,"a",'import { c as requestHandler, s as getResponse } from "./ssr.mjs";\n');
  for (let i=0;i<2;i++){const r=f.run();assert.equal(r.status,0,r.stderr);}
  assert.equal(readFileSync(f.paths.ssr,"utf8"),"export { server_default as a, getResponse as r, server_default as default };");
  assert.match(readFileSync(f.paths.companion,"utf8"),/requestHandler/);
  assert.equal(readFileSync(f.paths.pglite,"utf8"),"pglite.wasm");
});
test("repairs legacy helper cycle for its actual generated helper alias",t=>{
  const f=fixture(t,"s",'import { q as __exportAll$1 } from "./ssr.mjs";\n__exportAll$1({});\n');
  const r=f.run(); assert.equal(r.status,0,r.stderr);
  const body=readFileSync(f.paths.companion,"utf8");
  assert.match(body,/function __exportAll\$1/);assert.doesNotMatch(body,/from "\.\/ssr\.mjs"/);
});
for (const [name,companion,count] of [
  ["ambiguous renderer","",2],["unknown helper structure","__exportAll$1({});",1],
]) test(`fails closed: ${name}`,t=>{
  const f=fixture(t,"a",companion,count);
  assert.equal(f.run().status,1);
  assert.equal(readFileSync(f.paths.ssr,"utf8"),f.start);
});
