/** Exact-in, indicative-only boundary for the Jupiter ticket. */
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_U64 = 18_446_744_073_709_551_615n;
const POSITIVE_RAW = /^[1-9][0-9]{0,19}$/;
const DECIMALS = /^[0-9]+(?:\.[0-9]+)?$/;

function rawIsValid(value) {
  return typeof value === "string" && POSITIVE_RAW.test(value) && BigInt(value) <= MAX_U64;
}

export function budgetToUsdcRaw(usd) {
  const raw = Math.round(usd * 1e6);
  if (typeof usd !== "number" || !Number.isSafeInteger(raw) || raw < 1 || usd > 1_000_000 || raw / 1e6 !== usd) {
    throw new Error("Enter a positive amount with at most six decimal places.");
  }
  return String(raw);
}

export function checkExactInQuote(request, value) {
  if (!MINT_PATTERN.test(request.inputMint) || !MINT_PATTERN.test(request.outputMint) ||
      request.inputMint === request.outputMint || !rawIsValid(request.amount)) {
    throw new Error("Invalid quote intent.");
  }
  if (value == null || typeof value !== "object" ||
      value.inputMint !== request.inputMint || value.outputMint !== request.outputMint ||
      value.inAmount !== request.amount || value.swapMode !== "ExactIn" || value.slippageBps !== request.slippageBps ||
      !rawIsValid(value.outAmount) || !rawIsValid(value.otherAmountThreshold) ||
      BigInt(value.otherAmountThreshold) > BigInt(value.outAmount) ||
      typeof value.priceImpactPct !== "string" || !DECIMALS.test(value.priceImpactPct) ||
      !Number.isFinite(Number(value.priceImpactPct)) ||
      value.transaction != null || value.swapTransaction != null ||
      !Array.isArray(value.routePlan) || !value.routePlan.length) {
    throw new Error("Jupiter did not return an exact, non-signing quote for this request.");
  }
  return value;
}

export function formatRawAmount(raw, decimals) {
  if (!rawIsValid(raw) || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("Token amount or precision unavailable.");
  }
  if (decimals === 0) return raw;
  const padded = raw.padStart(decimals + 1, "0");
  const fraction = padded.slice(-decimals).replace(/0+$/, "");
  return padded.slice(0, -decimals) + (fraction ? "." + fraction : "");
}

/** Callers inject read-only quote/precision functions; no wallet or order state. */
export async function readIndicativeTicket({ mint, usd, side }, { readQuote, readDecimals }) {
  if (!MINT_PATTERN.test(mint) || mint === USDC_MINT || !["buy", "sell"].includes(side)) {
    throw new Error("Invalid mint or quote side.");
  }
  const usdcRaw = budgetToUsdcRaw(usd);
  const exact = async (inputMint, outputMint, amount) => {
    const intent = { inputMint, outputMint, amount, slippageBps: 100 };
    return checkExactInQuote(intent, await readQuote(intent));
  };
  const buy = await exact(USDC_MINT, mint, usdcRaw);
  if (side === "buy") {
    const decimals = await readDecimals(mint).catch(() => null);
    return { quote: buy, inputDecimals: 6, outputDecimals: decimals };
  }
  const decimals = await readDecimals(mint);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error("Mint precision could not be verified.");
  }
  const sell = await exact(mint, USDC_MINT, buy.outAmount);
  return { quote: sell, inputDecimals: decimals, outputDecimals: 6 };
}
