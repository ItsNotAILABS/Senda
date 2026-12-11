/** Quote-only Jupiter CLI. Never signs, never spends, never loads a key. The process call stays inside the quote, so a browser page can import the parser. */

/** `jup --format json spot quote --from <mint> --to <mint> --raw-amount <raw>` */
const JUP_BIN = "/usr/bin/jup";

const BASE58_MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const RAW_AMOUNT = /^[1-9][0-9]*$/;

export type JupCliQuote = {
  outAmount: string;
  inAmount: string;
  priceImpactPct: string;
};

type QuoteJson = {
  inAmount?: unknown;
  outAmount?: unknown;
  priceImpact?: unknown;
  error?: unknown;
  inputToken?: { decimals?: unknown };
  outputToken?: { decimals?: unknown };
};

/**
 * CLI JSON keys (v0.10.1): inputToken, outputToken, inAmount, outAmount,
 * inUsdValue, outUsdValue, priceImpact.
 * `inAmount` / `outAmount` are human-readable strings. `priceImpact` is a number.
 */
export function parseJupQuote(stdout: string): JupCliQuote {
  let row: QuoteJson;
  try {
    row = JSON.parse(stdout) as QuoteJson;
  } catch {
    throw new Error("Jupiter CLI quote was not JSON.");
  }
  if (!row || typeof row !== "object" || Array.isArray(row)) {
    throw new Error("Jupiter CLI quote was not JSON.");
  }
  if (typeof row.error === "string" && row.error.trim()) {
    throw new Error(row.error.trim().slice(0, 180));
  }
  if (typeof row.outAmount !== "string" || row.outAmount.length === 0) {
    throw new Error("Jupiter CLI quote omitted outAmount.");
  }
  if (typeof row.inAmount !== "string" || row.inAmount.length === 0) {
    throw new Error("Jupiter CLI quote omitted inAmount.");
  }
  if (typeof row.priceImpact !== "number" || !Number.isFinite(row.priceImpact)) {
    throw new Error("Jupiter CLI quote omitted priceImpact.");
  }
  return {
    outAmount: row.outAmount,
    inAmount: row.inAmount,
    priceImpactPct: String(row.priceImpact),
  };
}

export type JupCliPriced = JupCliQuote & { inDecimals: number; outDecimals: number; inRaw: string; outRaw: string };

export function humanToRaw(human: string, decimals: number): string {
  if (!/^\d+(\.\d+)?$/.test(human) || decimals < 0 || decimals > 18) throw new Error("Jupiter amount was not usable.");
  const [whole, frac = ""] = human.split(".");
  const padded = frac.slice(0, decimals).padEnd(decimals, "0");
  return (BigInt(whole) * 10n ** BigInt(decimals) + BigInt(padded || "0")).toString();
}

export function parseJupPriced(stdout: string): JupCliPriced {
  const base = parseJupQuote(stdout);
  const row = JSON.parse(stdout) as QuoteJson;
  const inDecimals = row.inputToken?.decimals;
  const outDecimals = row.outputToken?.decimals;
  if (typeof inDecimals !== "number" || typeof outDecimals !== "number") throw new Error("Jupiter CLI quote omitted decimals.");
  return {
    ...base,
    inDecimals,
    outDecimals,
    inRaw: humanToRaw(base.inAmount, inDecimals),
    outRaw: humanToRaw(base.outAmount, outDecimals),
  };
}

function assertQuoteInput(input: { inputMint: string; outputMint: string; amount: string }): void {
  if (!BASE58_MINT.test(input.inputMint) || !BASE58_MINT.test(input.outputMint)) {
    throw new Error("Mint must be 32-44 base58 characters.");
  }
  if (!RAW_AMOUNT.test(input.amount)) {
    throw new Error("Amount must be a positive integer string in raw units.");
  }
}

function quoteArgs(input: { inputMint: string; outputMint: string; amount: string }): string[] {
  return [
    "--format",
    "json",
    "spot",
    "quote",
    "--from",
    input.inputMint,
    "--to",
    input.outputMint,
    "--raw-amount",
    input.amount,
  ];
}

function cliFailure(stdout: string, stderr: string): Error {
  const trimmed = stdout.trim();
  if (trimmed.startsWith("{")) {
    try {
      parseJupQuote(trimmed);
    } catch (error) {
      if (error instanceof Error && error.message !== "Jupiter CLI quote was not JSON.")
        return error;
    }
  }
  const line = (stderr || stdout || "Jupiter CLI quote failed.")
    .trim()
    .split("\n")
    .map((part) => part.trim())
    .find(Boolean);
  return new Error((line || "Jupiter CLI quote failed.").slice(0, 180));
}

function runJup(args: readonly string[]): Promise<string> {
  if (
    args.some((arg) => arg === "--sign" || arg === "--key" || arg === "--keypair" || arg === "sign")
  ) {
    return Promise.reject(new Error("Quote will not sign."));
  }
  return new Promise((resolve, reject) => {
    void import("node:child_process").then(({ execFile }) => {
    execFile(
      JUP_BIN,
      args,
      { encoding: "utf8", timeout: 20_000, maxBuffer: 1_048_576 },
      (error, stdout, stderr) => {
        if (error) {
          reject(cliFailure(stdout ?? "", stderr ?? ""));
          return;
        }
        resolve(stdout ?? "");
      },
    );
    }).catch(reject);
  });
}

export function jupQuote(input: {
  inputMint: string;
  outputMint: string;
  amount: string;
}): Promise<JupCliQuote> {
  assertQuoteInput(input);
  return runJup(quoteArgs(input)).then(parseJupQuote);
}

export function jupQuotePriced(input: {
  inputMint: string;
  outputMint: string;
  amount: string;
}): Promise<JupCliPriced> {
  assertQuoteInput(input);
  return runJup(quoteArgs(input)).then(parseJupPriced);
}
