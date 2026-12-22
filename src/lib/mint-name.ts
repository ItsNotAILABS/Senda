/** The name of a mint. The book first. Jupiter if the book does not have it. Never the word Token. */

import { swapCoin } from "@/lib/swap-book";
import { extensionSymbol, metaplexNames, receivedMint, txLegs } from "@/lib/chain-scan";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";

export function knownSymbol(mint: string): string {
  if (!mint) return "";
  if (mint === USDC) return "USDC";
  if (mint === SOL) return "SOL";
  return swapCoin(mint)?.symbol || "";
}

export function realSymbol(value: string | undefined): string {
  const text = (value || "").trim();
  if (!text || text.toLowerCase() === "token") return "";
  return text;
}

export async function pullSymbol(mint: string): Promise<string> {
  const known = knownSymbol(mint);
  if (known) return known;
  const onChain = await readMintSymbol(mint);
  if (onChain) return onChain;
  try {
    const url = `https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return "";
    const rows = (await res.json()) as Array<{ id?: string; symbol?: string }>;
    const hit = Array.isArray(rows) ? rows.find((row) => row.id === mint) : undefined;
    return realSymbol(hit?.symbol).slice(0, 16);
  } catch {
    return "";
  }
}

const META = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";

async function readMintSymbol(mint: string): Promise<string> {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return "";
  try {
    const { chainRpc } = await import("@/lib/phantom");
    const { PublicKey } = await import("@solana/web3.js");
    const mintInfo = await chainRpc("getAccountInfo", [mint, { encoding: "jsonParsed" }]);
    const ext = extensionSymbol(mintInfo);
    if (ext) return ext;
    const program = new PublicKey(META);
    const [pda] = PublicKey.findProgramAddressSync(
      [new TextEncoder().encode("metadata"), program.toBytes(), new PublicKey(mint).toBytes()],
      program,
    );
    const meta = (await chainRpc("getAccountInfo", [pda.toBase58(), { encoding: "base64" }])) as {
      value?: { data?: [string, string] } | null;
    } | null;
    const b64 = meta?.value?.data?.[0];
    if (!b64) return "";
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return metaplexNames(raw)?.symbol || "";
  } catch {
    return "";
  }
}

/** Name and fee from the signature itself, when the receipt was filed without a ticker. */
export async function pullTxFace(signature: string): Promise<{ symbol: string; feeSol: number }> {
  if (!signature) return { symbol: "", feeSol: 0 };
  try {
    const { chainRpc } = await import("@/lib/phantom");
    const tx = await chainRpc("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 2 }]);
    const mint = receivedMint(tx);
    const symbol = mint ? await pullSymbol(mint) : "";
    return { symbol, feeSol: txLegs(tx).feeSol };
  } catch {
    return { symbol: "", feeSol: 0 };
  }
}
