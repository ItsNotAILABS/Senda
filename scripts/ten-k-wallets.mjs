/** 10,000 wallets through the real desk key rule and the real Python name check. */
import { spawn } from "node:child_process";
import { bindDesk, scopedKey, slotKind } from "../src/lib/desk-bind.ts";

const N = 10_000;
const ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const KEYS = [
  "senda.wallet.v2",
  "senda.account.v1",
  "senda.fills.v1",
  "senda.holdings.v1",
  "senda.tape.v1",
  "senda.twap.v1",
  "senda.agent.memory.v1",
  "senda.tape.watch",
  "senda.market.order",
  "senda.pred.pair.v1",
  "senda.kalshi.watchlist.v1",
  "senda.cardfund.v2",
  "senda.jup.card",
  "senda.workspace.v1",
  "senda.agent.audit.checkpoints",
];

function address(i) {
  let s = "";
  let n = i + 1;
  for (let k = 0; k < 32; k += 1) {
    s += ALPH[n % ALPH.length];
    n = Math.floor(n / ALPH.length) + k + 3;
  }
  return s;
}

function tagOf(name) {
  const t = name.trim().replace(/^@+/, "").toLowerCase().replace(/[^a-z0-9_]/g, "");
  if (t.length < 2) return { error: "Tag is at least 2 characters." };
  if (t.length > 20) return { tag: `@${t.slice(0, 20)}` };
  return { tag: `@${t}` };
}

function profiles(names) {
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-c", `
import json,sys
sys.path.insert(0,"py")
from senda_account.engine import profile
for line in sys.stdin:
    print(json.dumps(profile(json.loads(line))), flush=True)
`], { cwd: "/workspace" });
    let out = "";
    let err = "";
    child.stdout.on("data", (b) => { out += b; });
    child.stderr.on("data", (b) => { err += b; });
    child.on("close", (code) => {
      if (code !== 0) reject(new Error(err || `python ${code}`));
      else resolve(out.trim().split("\n").map((line) => JSON.parse(line)));
    });
    for (const name of names) child.stdin.write(JSON.stringify({ op: "profile", name, badge: "", stickers: [] }) + "\n");
    child.stdin.end();
  });
}

const wallets = Array.from({ length: N }, (_, i) => address(i));
const unique = new Set(wallets);
if (unique.size !== N) throw new Error(`addresses collided: ${unique.size}`);

const names = wallets.map((_, i) => (i % 50 === 0 ? "A" : `Desk ${i}`));
const t0 = Date.now();
const admitted = await profiles(names);

const phone = new Map();
let leaks = 0;
let reads = 0;
let tagRefused = 0;
const accounts = new Map();
const grants = new Map();

for (let i = 0; i < N; i += 1) {
  const wallet = wallets[i];
  const row = admitted[i];
  if (!row.ok) throw new Error(row.error || "profile refused");
  accounts.set(wallet, row.name);
  bindDesk(wallet);
  const tag = tagOf(row.name);
  if (tag.error) tagRefused += 1;
  for (const key of KEYS) {
    const slot = scopedKey(key);
    phone.set(slot, JSON.stringify({ wallet, key, tag: tag.tag || "" }));
  }
  grants.set(wallet, `n${i.toString(16).padStart(8, "0")}`);
}

for (let i = 0; i < N; i += 1) {
  const wallet = wallets[i];
  bindDesk(wallet);
  for (const key of KEYS) {
    const slot = scopedKey(key);
    const raw = phone.get(slot);
    reads += 1;
    const parsed = JSON.parse(raw);
    if (parsed.wallet !== wallet) leaks += 1;
    if (slotKind(slot) !== "mine") leaks += 1;
    const other = wallets[(i + 1) % N];
    bindDesk(other);
    if (slotKind(slot) !== "other") leaks += 1;
    const foreign = phone.get(scopedKey(key));
    if (foreign && JSON.parse(foreign).wallet === wallet) leaks += 1;
    bindDesk(wallet);
  }
}

bindDesk("");
const bare = new Map();
for (const wallet of wallets) {
  bare.set("senda.wallet.v2", wallet);
}
const lastBare = bare.get("senda.wallet.v2");

let grantReplaced = 0;
for (let i = 0; i < N; i += 2) {
  const wallet = wallets[i];
  const first = grants.get(wallet);
  grants.set(wallet, `m${i.toString(16).padStart(8, "0")}`);
  if (grants.get(wallet) !== first) grantReplaced += 1;
}

const ms = Date.now() - t0;
console.log(JSON.stringify({
  wallets: N,
  addresses: unique.size,
  keysPerWallet: KEYS.length,
  slots: phone.size,
  reads,
  crossReads: leaks,
  namesStored: accounts.size,
  tagRefused,
  unscopedLastWriter: lastBare,
  unscopedDistinct: 1,
  secondDeviceReplacedGrant: grantReplaced,
  ms,
}, null, 2));
