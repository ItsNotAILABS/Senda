/** SendaScan. Python decides the read. This file asks the chain. */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PublicKey } from "@solana/web3.js";
import { askNode } from "@/lib/solana-nodes";
import { pyPackage } from "@/lib/host-dir";
import { extensionSymbol, metaplexNames } from "@/lib/chain-scan";
import { loadTape } from "@/lib/world-book";
import { CONTRACT_REGISTRY } from "@/lib/contract-registry";

const KEY = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const META = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
const NFTS = ["mad_lads", "famous_fox_federation", "okay_bears", "degods", "claynosaurz", "tensorians", "smb_gen2", "froganas"];
const STAKE = "Stake11111111111111111111111111111111111111111";
const CAP = 6;

type Gate = { ok: boolean; ready?: boolean; id?: string; error?: string; reads?: string; group?: string; source?: string };
type Ask = { address?: string; mint?: string; signature?: string; slot?: number };

function py(body: unknown): Promise<Record<string, unknown>> {
  const root = pyPackage("senda_scan");
  if (!root) return Promise.reject(new Error("SendaScan is not on this host."));
  return new Promise((resolve, reject) => {
    const child = spawn("python3", ["-m", "senda_scan.engine"], { cwd: root });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("SendaScan did not answer."));
    }, 4000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString().slice(0, 180) || "SendaScan failed."));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(out).toString()) as Record<string, unknown>);
      } catch {
        reject(new Error("SendaScan returned nothing."));
      }
    });
    child.stdin.write(JSON.stringify(body));
    child.stdin.end();
  });
}

function goBooks(gets: Array<{ name: string; url: string }>): Promise<Array<{ name: string; body: unknown }>> {
  const bin = join(process.cwd(), "go", "sendamarket", "sendamarket");
  const cmd = existsSync(bin) ? bin : "go";
  const args = existsSync(bin) ? [] : ["run", "./go/sendamarket"];
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: process.cwd() });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (chunk) => out.push(chunk));
    child.stderr.on("data", (chunk) => err.push(chunk));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The market pull did not finish."));
    }, 12000);
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString().slice(0, 180) || "The market pull failed."));
        return;
      }
      try {
        const body = JSON.parse(Buffer.concat(out).toString()) as { ok?: boolean; books?: Array<{ name: string; body: unknown }> };
        resolve(body.books || []);
      } catch {
        reject(new Error("The market pull returned nothing."));
      }
    });
    child.stdin.write(JSON.stringify({ gets }));
    child.stdin.end();
  });
}

function key(value: string | undefined, label: string): string {
  const raw = (value || "").trim();
  if (!KEY.test(raw)) throw new Error(`Pass a ${label}.`);
  return raw;
}

function ui(amount: { uiAmount?: number | null; uiAmountString?: string; amount?: string; decimals?: number } | undefined): number {
  if (!amount) return 0;
  if (typeof amount.uiAmount === "number" && amount.uiAmount > 0) return amount.uiAmount;
  const fromString = Number(amount.uiAmountString || "");
  if (fromString > 0) return fromString;
  if (amount.amount && typeof amount.decimals === "number") return Number(amount.amount) / 10 ** amount.decimals;
  return 0;
}

async function tokensOf(owner: string) {
  const programs = [TOKEN, TOKEN_2022];
  const packs = await Promise.all(
    programs.map((programId) => askNode("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]).catch(() => null)),
  );
  const rows: Array<{ mint: string; amount: number; decimals: number }> = [];
  for (const pack of packs) {
    const value = (pack?.result as { value?: Array<{ account?: { data?: { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number | null; uiAmountString?: string; amount?: string; decimals?: number } } } } } }> } | null)?.value || [];
    for (const row of value) {
      const info = row.account?.data?.parsed?.info;
      const amount = ui(info?.tokenAmount);
      if (!info?.mint || !(amount > 0)) continue;
      rows.push({ mint: info.mint, amount, decimals: info.tokenAmount?.decimals ?? 0 });
    }
  }
  return rows.slice(0, 40);
}

async function mintSymbol(mint: string): Promise<string> {
  const info = await askNode("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
  const ext = extensionSymbol(info.result);
  if (ext) return ext;
  const program = new PublicKey(META);
  const [pda] = PublicKey.findProgramAddressSync(
    [new TextEncoder().encode("metadata"), program.toBytes(), new PublicKey(mint).toBytes()],
    program,
  );
  const meta = await askNode("getAccountInfo", [pda.toBase58(), { encoding: "base64" }]);
  const b64 = (meta.result as { value?: { data?: [string, string] } | null } | null)?.value?.data?.[0];
  if (!b64) return "";
  return metaplexNames(Uint8Array.from(Buffer.from(b64, "base64")))?.symbol || "";
}

async function recentTxs(address: string) {
  const listed = await askNode("getSignaturesForAddress", [address, { limit: CAP }]);
  const sigs = ((listed.result as Array<{ signature?: string }> | null) || []).map((row) => row.signature || "").filter(Boolean);
  const full = await Promise.all(
    sigs.map((signature) => askNode("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]).catch(() => null)),
  );
  const rows = [];
  for (let i = 0; i < sigs.length; i += 1) {
    const tx = full[i]?.result;
    if (!tx) continue;
    const judged = await py({ op: "classify", tx, owner: address });
    rows.push({ signature: sigs[i], ...judged });
  }
  return { via: listed.via, cap: CAP, rows };
}

export async function scanCatalog() {
  return py({ op: "catalog" });
}

export async function scan(service: string, input: Ask) {
  const opened = (await py({ op: "gate", service })) as Gate;
  if (!opened.ok) return opened;
  if (!opened.ready) return { ok: true, ready: false, service, source: "chain", note: opened.reads };
  if (service === "chain.info") {
    const [slot, epoch, supply] = await Promise.all([
      askNode("getSlot", []),
      askNode("getEpochInfo", []),
      askNode("getSupply", []),
    ]);
    const bag = supply.result as { value?: { total?: number; circulating?: number } } | null;
    return { ok: true, ready: true, service, source: "chain", via: slot.via, slot: slot.result, epoch: epoch.result, supply: bag?.value || null };
  }
  if (service === "block.latest") {
    const slot = await askNode("getSlot", []);
    return { ok: true, ready: true, service, source: "chain", via: slot.via, slot: slot.result };
  }
  if (service === "block.detail" || service === "block.transactions") {
    const slot = input.slot && input.slot > 0 ? input.slot : Number((await askNode("getSlot", [])).result) || 0;
    const block = await askNode("getBlock", [slot, { transactionDetails: "signatures", rewards: false, maxSupportedTransactionVersion: 0 }]);
    const body = block.result as { blockTime?: number; blockhash?: string; signatures?: string[] } | null;
    const signatures = body?.signatures || [];
    if (service === "block.transactions") {
      return { ok: true, ready: true, service, source: "chain", via: block.via, slot, signatures: signatures.slice(0, 40) };
    }
    return { ok: true, ready: true, service, source: "chain", via: block.via, slot, blockTime: body?.blockTime || null, blockhash: body?.blockhash || "", count: signatures.length };
  }
  if (service === "token.meta") {
    const mint = key(input.mint, "mint");
    const [info, supply, symbol] = await Promise.all([
      askNode("getAccountInfo", [mint, { encoding: "jsonParsed" }]),
      askNode("getTokenSupply", [mint]),
      mintSymbol(mint),
    ]);
    const parsed = (info.result as { value?: { data?: { parsed?: { info?: { decimals?: number } } } } } | null)?.value?.data?.parsed?.info;
    const minted = supply.result as { value?: { uiAmount?: number; decimals?: number } } | null;
    return { ok: true, ready: true, service, source: "chain", via: info.via, mint, symbol, decimals: parsed?.decimals ?? minted?.value?.decimals ?? null, supply: minted?.value?.uiAmount ?? null };
  }
  if (service === "token.holders") {
    const mint = key(input.mint, "mint");
    const [largest, supply] = await Promise.all([
      askNode("getTokenLargestAccounts", [mint]),
      askNode("getTokenSupply", [mint]),
    ]);
    const rows = ((largest.result as { value?: Array<{ address?: string; uiAmount?: number }> } | null)?.value || []).slice(0, 20);
    const minted = Number((supply.result as { value?: { uiAmount?: number } } | null)?.value?.uiAmount) || 0;
    const tape = await loadTape().catch(() => []);
    const known = tape.find((row) => row.id === mint);
    return {
      ok: true,
      ready: true,
      service,
      source: "chain",
      via: largest.via,
      mint,
      count: known?.holders && known.holders > 0 ? known.holders : null,
      note: "Largest accounts are this chain read. The count is the holder count already on the tape, when that tape sent one.",
      supply: minted || null,
      holders: rows.map((row) => ({
        account: row.address || "",
        amount: Number(row.uiAmount) || 0,
        share: minted > 0 ? (Number(row.uiAmount) || 0) / minted : null,
      })),
    };
  }
  if (service === "account.detail") {
    const address = key(input.address, "address");
    const [info, balance] = await Promise.all([
      askNode("getAccountInfo", [address, { encoding: "jsonParsed" }]),
      askNode("getBalance", [address]),
    ]);
    const value = (info.result as { value?: { owner?: string; executable?: boolean; space?: number } | null } | null)?.value;
    return { ok: true, ready: true, service, source: "chain", via: balance.via, address, lamports: balance.result, sol: Number(balance.result || 0) / 1e9, owner: value?.owner || "", executable: Boolean(value?.executable) };
  }
  if (service === "account.portfolio") {
    const address = key(input.address, "address");
    const [balance, tokens] = await Promise.all([askNode("getBalance", [address]), tokensOf(address)]);
    return { ok: true, ready: true, service, source: "chain", via: balance.via, address, sol: Number(balance.result || 0) / 1e9, tokens };
  }
  if (service === "account.transactions") {
    const address = key(input.address, "address");
    const listed = await askNode("getSignaturesForAddress", [address, { limit: 12 }]);
    return { ok: true, ready: true, service, source: "chain", via: listed.via, address, transactions: listed.result };
  }
  if (service === "account.transfers" || service === "account.defi") {
    const address = key(input.address, "address");
    const pulled = await recentTxs(address);
    const rows = service === "account.defi" ? pulled.rows.filter((row) => row.kind === "swap") : pulled.rows.filter((row) => row.kind === "transfer" || row.kind === "swap");
    return { ok: true, ready: true, service, source: "chain", via: pulled.via, address, cap: pulled.cap, rows };
  }
  if (service === "transaction.detail" || service === "transaction.actions" || service === "transaction.fees") {
    const signature = (input.signature || "").trim();
    if (!SIG.test(signature)) throw new Error("Pass a signature.");
    const tx = await askNode("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0 }]);
    const judged = await py({ op: "classify", tx: tx.result, owner: input.address || "" });
    if (service === "transaction.fees") return { ok: true, ready: true, service, source: "chain", via: tx.via, signature, feeSol: judged.feeSol };
    if (service === "transaction.actions") return { ok: true, ready: true, service, source: "chain", via: tx.via, signature, kind: judged.kind, legs: judged.legs, receivedMint: judged.receivedMint };
    return { ok: true, ready: true, service, source: "chain", via: tx.via, signature, ...judged };
  }
  if (service === "token.price" || service === "token.trending" || service === "market.list" || service === "market.volume") {
    const tape = await loadTape();
    const ranked = await py({ op: "rank", service, mint: input.mint || "", rows: tape.slice(0, 2000) });
    return { ...ranked, service };
  }
  if (service === "token.markets") {
    const mint = key(input.mint, "mint");
    const books = await goBooks([{ name: "pools", url: `https://datapi.jup.ag/v1/pools?assetIds=${mint}` }]);
    const shaped = await py({ op: "pools", mint, body: books[0]?.body || {} });
    return { ...shaped, service };
  }
  if (service === "token.transfers") {
    const mint = key(input.mint, "mint");
    const listed = await askNode("getSignaturesForAddress", [mint, { limit: 12 }]);
    return { ok: true, ready: true, service, source: "chain", via: listed.via, mint, note: "Signatures that named this mint. Not every transfer.", transactions: listed.result };
  }
  if (service === "account.stake") {
    const address = key(input.address, "address");
    const tokens = await tokensOf(address);
    const native = await askNode("getProgramAccounts", [STAKE, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, filters: [{ memcmp: { offset: 44, bytes: address } }] }]).catch(() => null);
    const accounts = Array.isArray(native?.result) ? (native?.result as Array<{ pubkey?: string }>).map((row) => row.pubkey || "").filter(Boolean) : [];
    const judged = await py({ op: "stake", tokens, native: accounts });
    return { ...judged, service, via: native?.via || "", note: accounts.length ? judged.note : "The node did not return native stake accounts. Liquid stake is still listed." };
  }
  if (service === "nft.collections") {
    const books = await goBooks(NFTS.map((name) => ({ name, url: `https://api-mainnet.magiceden.dev/v2/collections/${name}/stats` })));
    const shaped = await py({ op: "nft-collections", books });
    return { ...shaped, service };
  }
  if (service === "nft.activities") {
    const symbol = (input.address || "mad_lads").trim();
    if (!NFTS.includes(symbol)) throw new Error("That collection is not on this desk.");
    const books = await goBooks([{ name: symbol, url: `https://api-mainnet.magiceden.dev/v2/collections/${encodeURIComponent(symbol)}/listings?offset=0&limit=8` }]);
    const shaped = await py({ op: "nft-activity", body: books[0]?.body || [] });
    return { ...shaped, service, symbol };
  }
  if (service === "program.list") {
    const programs = CONTRACT_REGISTRY.filter((row) => row.kind === "program" && row.address);
    return { ok: true, ready: true, service, source: "registry", programs: programs.map((row) => ({ id: row.id, name: row.name, address: row.address, does: row.does })) };
  }
  return { ok: false, error: "That SendaScan read is not wired." };
}
