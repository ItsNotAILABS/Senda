/** Calls the orb-links scripts. Does not reimplement the verdict. */

export type OrbVerdict = "FRESH" | "STALE" | "MISSING" | "UNKNOWN" | "INDEX";

export type OrbHit = {
  engine: "orb-links";
  line: string;
  path: string;
  verdict: OrbVerdict;
  link: string;
  signs: false;
};

export function readVerdict(text: string): { path: string; verdict: OrbVerdict; link: string } {
  const line = text.trim().split("\n").filter(Boolean).pop() || "";
  const exact = /^EXACT\s+(\S+)\s+(FRESH|STALE|MISSING)(?:\s+link=([0-9a-f]{32}))?/i.exec(line);
  if (exact) {
    const verdict = exact[2].toUpperCase() as "FRESH" | "STALE" | "MISSING";
    return { path: exact[1], verdict, link: exact[3] || "" };
  }
  if (line.startsWith("UNKNOWN")) return { path: line.slice(7).trim(), verdict: "UNKNOWN", link: "" };
  return { path: "", verdict: "UNKNOWN", link: "" };
}

function cleanPath(path: string): string {
  const rel = path.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/^\/+/, "");
  if (!rel || rel.length > 400 || rel.includes("\0") || rel.split("/").includes("..")) {
    throw new Error("That is not a path on this desk.");
  }
  return rel;
}

function runPy(args: string[], ms: number): Promise<string> {
  if (typeof window !== "undefined") return Promise.reject(new Error("Orb links run on the desk, not in the browser."));
  const root = process.cwd();
  return import("node:child_process").then(
    ({ spawn }) =>
      new Promise((resolve, reject) => {
        const child = spawn("python3", args, {
          cwd: root,
          env: { ...process.env, INDEX: `${root}/links.json` },
        });
        const out: Buffer[] = [];
        const err: Buffer[] = [];
        child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
        child.stderr.on("data", (chunk: Buffer) => err.push(chunk));
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error("Orb links did not answer."));
        }, ms);
        child.on("error", () => {
          clearTimeout(timer);
          reject(new Error("Python is not on this host."));
        });
        child.on("close", () => {
          clearTimeout(timer);
          const text = Buffer.concat(out).toString().trim();
          const fail = Buffer.concat(err).toString().trim();
          resolve(text || fail);
        });
      }),
  );
}

/** python3 build_links.py — the index, not a copy of it. */
export async function indexOrb(): Promise<OrbHit> {
  const text = await runPy(["build_links.py"], 90_000);
  return { engine: "orb-links", line: text || "The index did not print.", path: "", verdict: "INDEX", link: "", signs: false };
}

/** python3 resolve_link.py — EXACT path FRESH, STALE, or MISSING. */
export async function resolveOrb(input: { path?: string; token?: string }): Promise<OrbHit> {
  const token = (input.token || "").trim().toLowerCase();
  const path = input.path ? cleanPath(input.path) : "";
  const args = token && !path ? ["resolve_link.py", token] : ["resolve_link.py", "--path", path];
  if (!path && !/^[0-9a-f]{32}$/.test(token)) throw new Error(token ? "A link token is 32 hex characters." : "Pass a path or a link token.");
  const text = await runPy(args, 12_000);
  const hit = readVerdict(text);
  return { engine: "orb-links", line: text.split("\n").filter(Boolean).pop() || text, path: hit.path || path, verdict: hit.verdict, link: hit.link, signs: false };
}
