/** Fixed Solana CLI calls. No free-form shell. Devnet only. The house key never leaves the server. */
import { PublicKey } from "@solana/web3.js";
import { coverCheck, explainPayment } from "./payment-error.ts";
import { readTreasuryNote } from "./host-dir.ts";
import { DEVNET_USDC } from "./sign-policy.ts";

const URL = "https://api.devnet.solana.com";
const PROGRAM = "DeJVhSszpHrwHonu78hnYxrQxcr6ZEuYgwZmzYQYXpwy";
const TREASURY = "D7ZbAbJUkDEU4tfqcWQNGSHBXXrdfZKmrvgovvSQEvJb";
const HOUSE = "FMn74h5jZMPXoKYYWSTxHiD5j6PeAVsAc6ftkxg6apvA";

export function sendAllowed(sol: number): boolean {
  return Number.isFinite(sol) && sol >= 0.01 && sol <= 0.25;
}

function pubkey(value: string): string {
  return new PublicKey(value).toBase58();
}

async function cliBin(): Promise<string> {
  const { access } = await import("node:fs/promises");
  const candidates = [
    process.env.SOLANA_CLI,
    "/root/.local/share/solana/install/active_release/bin/solana",
  ].filter((item): item is string => Boolean(item));
  for (const path of candidates) {
    try {
      await access(path);
      return path;
    } catch {
      /* next */
    }
  }
  throw new Error("The Solana CLI is not installed on this server. Nothing was sent.");
}

async function houseKey(): Promise<string> {
  const path = "/tmp/senda-keys/coffer-devnet.json";
  const { access, mkdir, writeFile } = await import("node:fs/promises");
  try {
    await access(path);
    return path;
  } catch {
    /* write it from the key file */
  }
  const text = await readTreasuryNote();
  const row = text.match(/COFFER WALLET KEYPAIR\n(\[[0-9,]+\])/);
  if (!row) throw new Error("The house key is not on this machine. Nothing was sent.");
  try {
    await mkdir("/tmp/senda-keys", { recursive: true });
    await writeFile(path, row[1], { mode: 0o600 });
  } catch {
    throw new Error("The house key is not on this machine. Nothing was sent.");
  }
  return path;
}

function run(bin: string, args: string[]): Promise<string> {
  return import("node:child_process").then(
    ({ execFile }) =>
      new Promise((resolve, reject) => {
        execFile(bin, args, { timeout: 60_000 }, (error, stdout, stderr) => {
          if (error) reject(new Error((stderr || error.message).trim().slice(0, 360)));
          else resolve(stdout);
        });
      }),
  );
}

export async function cliBalance(address: string): Promise<number> {
  const bin = await cliBin();
  const out = await run(bin, ["balance", pubkey(address), "--url", URL, "--output", "json"]);
  const row = JSON.parse(out) as { lamports?: number };
  return (row.lamports ?? 0) / 1_000_000_000;
}

export type CliDesk = {
  house: string;
  houseSol: number;
  programId: string;
  authority: string;
  treasury: string;
  spendOpen: boolean;
  magic: string;
};

export async function cliDesk(): Promise<CliDesk> {
  const bin = await cliBin();
  const key = await houseKey();
  const [balanceOut, programOut, accountOut] = await Promise.all([
    run(bin, ["balance", HOUSE, "--url", URL, "--output", "json"]),
    run(bin, ["program", "show", PROGRAM, "--url", URL, "--keypair", key, "--output", "json"]),
    run(bin, ["account", TREASURY, "--url", URL, "--output", "json"]),
  ]);
  const balance = JSON.parse(balanceOut) as { lamports?: number };
  const program = JSON.parse(programOut) as { programId?: string; authority?: string };
  const account = JSON.parse(accountOut) as { account?: { data?: [string, string] } };
  const raw = Buffer.from(account.account?.data?.[0] || "", "base64");
  return {
    house: HOUSE,
    houseSol: (balance.lamports ?? 0) / 1_000_000_000,
    programId: program.programId || PROGRAM,
    authority: program.authority || "",
    treasury: TREASURY,
    spendOpen: raw[10] === 1,
    magic: raw.subarray(0, 8).toString() || "",
  };
}

/** The house wallet pays an agent address. Phantom is not asked. Mainnet is not asked. */
export async function cliSend(to: string, sol: number): Promise<{ signature: string; houseSol: number; toSol: number }> {
  const key = await houseKey();
  const row = await cliSendFrom(key, to, sol);
  return { signature: row.signature, houseSol: row.fromSol, toSol: row.toSol };
}

/** An agent wallet pays another address. The key file is the agent's, not Phantom. */
export async function cliSendFrom(keyFile: string, to: string, sol: number): Promise<{ signature: string; from: string; fromSol: number; toSol: number }> {
  if (!sendAllowed(sol)) throw new Error("A send is 0.01 to 0.25 SOL on devnet. Nothing was sent.");
  let dest: string;
  try {
    dest = pubkey(to);
  } catch {
    throw new Error("That is not a Solana address. Nothing was sent.");
  }
  const bin = await cliBin();
  const from = pubkey((await run(bin, ["address", "--keypair", keyFile])).trim());
  if (from === dest) throw new Error("The sender and the receiver are the same account. Nothing was sent.");
  const have = await cliBalance(from);
  const covered = coverCheck(Math.round(have * 1_000_000_000), sol);
  if (!covered.ok) throw new Error(covered.why);
  let signature = "";
  try {
    const out = await run(bin, [
      "transfer",
      dest,
      sol.toFixed(9).replace(/0+$/, "").replace(/\.$/, ""),
      "--from",
      keyFile,
      "--keypair",
      keyFile,
      "--url",
      URL,
      "--allow-unfunded-recipient",
      "--output",
      "json",
    ]);
    const row = JSON.parse(out) as { signature?: string };
    if (!row.signature) throw new Error("The CLI did not return a signature. Nothing was confirmed.");
    signature = row.signature;
    await run(bin, ["confirm", row.signature, "--url", URL]);
  } catch (error) {
    if (signature) throw new Error(`Submitted ${signature}. It was not confirmed. Do not send it again.`);
    throw new Error(explainPayment(error));
  }
  const [fromSol, toSol] = await Promise.all([cliBalance(from), cliBalance(dest)]);
  return { signature, from, fromSol, toSol };
}

export async function cliRent(bytes: number): Promise<{ lamports: number; sol: number }> {
  if (!Number.isInteger(bytes) || bytes < 0 || bytes > 10_000_000) throw new Error("Rent needs a byte length. Nothing was asked.");
  const bin = await cliBin();
  const out = await run(bin, ["rent", String(bytes), "--url", URL, "--output", "json"]);
  const row = JSON.parse(out) as { rentExemptMinimumLamports?: number };
  const lamports = row.rentExemptMinimumLamports ?? 0;
  return { lamports, sol: lamports / 1_000_000_000 };
}

export async function cliProgramAddress(): Promise<{ programId: string; keyFile: string }> {
  const bin = await cliBin();
  const keygen = bin.replace(/solana$/, "solana-keygen");
  const keyFile = `/tmp/senda-keys/launch-${Date.now()}.json`;
  await run(keygen, ["new", "--no-bip39-passphrase", "--force", "-s", "-o", keyFile]);
  const programId = pubkey((await run(bin, ["address", "--keypair", keyFile])).trim());
  return { programId, keyFile };
}

export async function cliDeploy(keyFile: string): Promise<{ programId: string }> {
  if (!/^\/tmp\/senda-keys\/launch-\d+\.json$/.test(keyFile)) throw new Error("That is not a launch program key. Nothing was deployed.");
  const bin = await cliBin();
  const payer = await houseKey();
  const { existsSync } = await import("node:fs");
  const { join } = await import("node:path");
  const binary = join(process.cwd(), "chain/treasury/target/deploy/senda_treasury.so");
  if (!existsSync(binary)) throw new Error("The treasury program is not on this host. Nothing was deployed.");
  const out = await run(bin, [
    "program",
    "deploy",
    binary,
    "--url",
    URL,
    "--program-id",
    keyFile,
    "--keypair",
    payer,
    "--upgrade-authority",
    payer,
    "--output",
    "json",
  ]);
  const row = JSON.parse(out) as { programId?: string };
  if (!row.programId) throw new Error("The CLI did not deploy a program.");
  return { programId: row.programId };
}

async function splBin(): Promise<string> {
  const bin = await cliBin();
  return bin.replace(/solana$/, "spl-token");
}

export async function cliUsdcBalance(address: string): Promise<number> {
  const spl = await splBin();
  try {
    const out = await run(spl, ["balance", DEVNET_USDC, "--owner", pubkey(address), "--url", URL]);
    const n = Number(out.trim());
    return Number.isFinite(n) ? n : 0;
  } catch (error) {
    const text = error instanceof Error ? error.message : "";
    if (/could not find token account/i.test(text)) return 0;
    throw new Error(explainPayment(error));
  }
}

export async function cliHouseUsdc(to: string, usd: number): Promise<{ signature: string; from: string; fromUsdc: number; toUsdc: number }> {
  return cliUsdcSend(await houseKey(), to, usd);
}

/** Devnet USDC only. The caller has already reserved the policy cap. */
export async function cliUsdcSend(keyFile: string, to: string, usd: number): Promise<{ signature: string; from: string; fromUsdc: number; toUsdc: number }> {
  const amount = Math.round(usd * 100) / 100;
  if (!(amount >= 0.01) || amount > 5) throw new Error("A server sign is $0.01 to $5 of devnet USDC. Nothing was signed.");
  let dest: string;
  try {
    dest = pubkey(to);
  } catch {
    throw new Error("That is not a Solana address. Nothing was signed.");
  }
  const bin = await cliBin();
  const from = pubkey((await run(bin, ["address", "--keypair", keyFile])).trim());
  if (from === dest) throw new Error("The sender and the receiver are the same account. Nothing was signed.");
  const have = await cliUsdcBalance(from);
  if (have + 1e-9 < amount) throw new Error(`The account has ${have.toFixed(2)} USDC. That is not enough for $${amount.toFixed(2)}. Nothing was signed.`);
  const spl = await splBin();
  let signature = "";
  try {
    const out = await run(spl, [
      "transfer",
      DEVNET_USDC,
      amount.toFixed(2),
      dest,
      "--owner",
      keyFile,
      "--fee-payer",
      keyFile,
      "--url",
      URL,
      "--fund-recipient",
      "--allow-unfunded-recipient",
      "--output",
      "json",
    ]);
    const row = JSON.parse(out) as { signature?: string };
    if (!row.signature) throw new Error("The CLI did not return a signature. Nothing was confirmed.");
    signature = row.signature;
    await run(bin, ["confirm", signature, "--url", URL]);
  } catch (error) {
    if (signature) throw new Error(`Submitted ${signature}. It was not confirmed. Do not send it again.`);
    throw new Error(explainPayment(error));
  }
  const [fromUsdc, toUsdc] = await Promise.all([cliUsdcBalance(from), cliUsdcBalance(dest)]);
  return { signature, from, fromUsdc, toUsdc };
}
