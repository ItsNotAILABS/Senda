import { mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = join(root, "dist");

await mkdir(outDir, { recursive: true });
await cp(join(root, "public"), join(outDir, "public"), { recursive: true });
for (const file of ["server.mjs", "agent-engine.mjs", "research-service.mjs"]) {
  const src = await readFile(join(root, file), "utf8");
  await writeFile(join(outDir, file), src, "utf8");
}
console.log("Built @senda/agent-app into", outDir);
