/** deBridge builds the cross-chain order. The source wallet signs it. */

import { bridgeAffiliate } from "@/lib/venue-cut";
import { Buffer } from "buffer";
import { AddressLookupTableAccount, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import { rpc } from "@/lib/phantom";
import { sendVersioned } from "@/lib/phantom";
import { mayanQuote, type Json } from "@/lib/mayan-quote";
import { signMayan } from "@/lib/mayan-sign";

const CREATE = "https://dln.debridge.finance/v1.0/dln/order/create-tx";

export type BridgeToken = { symbol: string; address: string; decimals: number };
export type BridgeChain = { id: string; name: string; chainId: number; kind: "solana" | "evm"; tokens: BridgeToken[] };

const NATIVE = "0x0000000000000000000000000000000000000000";

export const BRIDGE: BridgeChain[] = [
  {
    id: "solana",
    name: "Solana",
    chainId: 7565164,
    kind: "solana",
    tokens: [
      { symbol: "USDC", address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", decimals: 6 },
      { symbol: "USDT", address: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", decimals: 6 },
      { symbol: "SOL", address: "11111111111111111111111111111111", decimals: 9 },
    ],
  },
  {
    id: "ethereum",
    name: "Ethereum",
    chainId: 1,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", decimals: 6 },
      { symbol: "USDT", address: "0xdAC17F958D2ee523a2206206994597C13D831ec7", decimals: 6 },
      { symbol: "ETH", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "base",
    name: "Base",
    chainId: 8453,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", decimals: 6 },
      { symbol: "USDT", address: "0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2", decimals: 6 },
      { symbol: "ETH", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "arbitrum",
    name: "Arbitrum",
    chainId: 42161,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", decimals: 6 },
      { symbol: "USDT", address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", decimals: 6 },
      { symbol: "ETH", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "polygon",
    name: "Polygon",
    chainId: 137,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", decimals: 6 },
      { symbol: "USDT", address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", decimals: 6 },
      { symbol: "POL", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "optimism",
    name: "Optimism",
    chainId: 10,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", decimals: 6 },
      { symbol: "USDT", address: "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", decimals: 6 },
      { symbol: "ETH", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "avalanche",
    name: "Avalanche",
    chainId: 43114,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", decimals: 6 },
      { symbol: "USDT", address: "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7", decimals: 6 },
      { symbol: "AVAX", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "bnb",
    name: "BNB Chain",
    chainId: 56,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", decimals: 18 },
      { symbol: "USDT", address: "0x55d398326f99059fF775485246999027B3197955", decimals: 18 },
      { symbol: "BNB", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "monad",
    name: "Monad",
    chainId: 100000030,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0x754704Bc059F8C67012fEd69BC8A327a5aafb603", decimals: 6 },
      { symbol: "MON", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "hyperevm",
    name: "HyperEVM",
    chainId: 100000022,
    kind: "evm",
    tokens: [
      { symbol: "USDC", address: "0xb88339cb7199b77e23db6e890353e22632ba630f", decimals: 6 },
      { symbol: "HYPE", address: NATIVE, decimals: 18 },
    ],
  },
  {
    id: "robinhood",
    name: "Robinhood",
    chainId: 4663,
    kind: "evm",
    tokens: [{ symbol: "ETH", address: NATIVE, decimals: 18 }],
  },
];

export type BridgeQuote = {
  send: number;
  receive: number;
  receiveSymbol: string;
  impact: number;
  tx: { data: string; to?: string; value?: string; encoding?: "hex" | "base64" };
  srcKind: "solana" | "evm";
  venue: string;
  hops: string[];
  sameUnit?: boolean;
  mayan?: { quote: Json; at: number; dest: string };
  cut: string;
};

type Raw = {
  errorMessage?: string;
  usdPriceImpact?: number;
  estimation?: { dstChainTokenOut?: { symbol?: string; amount?: string; decimals?: number } };
  tx?: { data?: string; to?: string; value?: string };
};

export async function quoteBridge(input: {
  src: BridgeChain;
  dst: BridgeChain;
  tokenIn: BridgeToken;
  tokenOut: BridgeToken;
  amount: number;
  sender: string;
  recipient: string;
}): Promise<BridgeQuote> {
  if (input.src.chainId === input.dst.chainId && input.tokenIn.address === input.tokenOut.address) {
    throw new Error("Pick a different chain or token.");
  }
  const atoms = BigInt(Math.round(input.amount * 10 ** input.tokenIn.decimals));
  if (atoms <= 0n) throw new Error("Enter an amount.");
  const lanes = await Promise.all([
    debridgeQuote(input, atoms).catch(() => null),
    lifiQuote(input, atoms).catch(() => null),
    input.src.kind === "solana" ? relayQuote(input, atoms).catch(() => null) : null,
    input.src.kind === "solana" ? mayanLane(input).catch(() => null) : null,
    acrossQuote(input, atoms).catch(() => null),
  ]);
  const ready = lanes.filter((row): row is BridgeQuote => row != null && (!!row.mayan || !!row.tx.data));
  if (!ready.length) throw new Error("No bridge returned an order for that route.");
  const stables = stable(input.tokenIn.symbol) && stable(input.tokenOut.symbol);
  const floor = stables ? input.amount * 0.95 : 0;
  const ranked = ready.filter((row) => row.receive >= floor).sort((a, b) => b.receive - a.receive);
  if (!ranked.length) throw new Error("Every quote was more than 5% light. Nothing was prepared.");
  const best = ranked[0];
  const others = ranked.slice(1).map((row) => `${row.venue} ${row.receive.toFixed(2)}`).join(", ");
  return {
    ...best,
    sameUnit: stables,
    cut: `${best.venue} pays the most of the orders that can be signed.${others ? ` Also quoted: ${others}.` : ""} The other chain has not settled.`,
  };
}

function stable(symbol: string): boolean {
  return symbol === "USDC" || symbol === "USDT";
}

function hop(tool: string, from: string, to: string): string {
  return from && to ? `${tool} · ${from} → ${to}` : tool;
}

type LifiStep = { type?: string; tool?: string; action?: { fromToken?: { symbol?: string }; toToken?: { symbol?: string } } };

function lifiHops(steps: LifiStep[] | undefined, fallback: string): string[] {
  const hops = (steps || [])
    .filter((step) => step.type !== "protocol")
    .map((step) => hop(step.tool || "hop", step.action?.fromToken?.symbol || "", step.action?.toToken?.symbol || ""));
  return hops.length ? hops : [fallback];
}

const LIFI_SOL = "1151111081099710";
const RELAY_SOL = 792703809;
const RELAY_ID: Record<string, number> = {
  ethereum: 1,
  base: 8453,
  arbitrum: 42161,
  polygon: 137,
  optimism: 10,
  avalanche: 43114,
  bnb: 56,
  robinhood: 4663,
  hyperevm: 999,
};
const ACROSS_SOL = "34268394551451";
const ACROSS_CHAIN: Record<string, string> = {
  solana: ACROSS_SOL,
  ethereum: "1",
  base: "8453",
  arbitrum: "42161",
  polygon: "137",
  optimism: "10",
  avalanche: "43114",
  bnb: "56",
};

async function acrossQuote(input: Parameters<typeof quoteBridge>[0], atoms: bigint): Promise<BridgeQuote | null> {
  const origin = ACROSS_CHAIN[input.src.id];
  const dest = ACROSS_CHAIN[input.dst.id];
  if (!origin || !dest || input.tokenIn.address === NATIVE || input.tokenOut.address === NATIVE) return null;
  const q = new URLSearchParams({
    tradeType: "exactInput",
    amount: atoms.toString(),
    inputToken: input.tokenIn.address,
    outputToken: input.tokenOut.address,
    originChainId: origin,
    destinationChainId: dest,
    depositor: input.sender,
    recipient: input.recipient,
  });
  const res = await fetch(`https://app.across.to/api/swap/approval?${q}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
  const body = (await res.json()) as {
    expectedOutputAmount?: string;
    swapTx?: { ecosystem?: string; data?: string; to?: string; value?: string };
  };
  const raw = body.expectedOutputAmount;
  const tx = body.swapTx;
  if (!res.ok || !raw || !tx?.data) return null;
  const receive = Number(raw) / 10 ** input.tokenOut.decimals;
  if (!(receive > 0)) return null;
  const solana = input.src.kind === "solana";
  if (solana && tx.ecosystem && tx.ecosystem !== "svm") return null;
  if (!solana && !tx.to) return null;
  return {
    send: input.amount,
    receive,
    receiveSymbol: input.tokenOut.symbol,
    impact: input.amount > 0 ? (input.amount - receive) / input.amount : 0,
    tx: solana ? { data: tx.data, encoding: "base64" } : { data: tx.data, to: tx.to, value: tx.value },
    srcKind: input.src.kind,
    venue: "Across",
    hops: [hop("Across", input.tokenIn.symbol, input.tokenOut.symbol)],
    cut: "",
  };
}

async function lifiQuote(input: Parameters<typeof quoteBridge>[0], atoms: bigint): Promise<BridgeQuote | null> {
  const fromChain = input.src.kind === "solana" ? LIFI_SOL : String(input.src.chainId);
  const toChain = input.dst.kind === "solana" ? LIFI_SOL : String(input.dst.chainId);
  const q = new URLSearchParams({
    fromChain,
    toChain,
    fromToken: input.tokenIn.address,
    toToken: input.tokenOut.address,
    fromAmount: atoms.toString(),
    fromAddress: input.sender,
    toAddress: input.recipient,
  });
  const res = await fetch(`https://li.quest/v1/quote?${q}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(12_000) });
  const body = (await res.json()) as { tool?: string; estimate?: { toAmount?: string }; includedSteps?: LifiStep[]; transactionRequest?: { data?: string; to?: string; value?: string } };
  const tx = body.transactionRequest;
  const raw = body.estimate?.toAmount;
  if (!res.ok || !tx?.data || !raw) return null;
  if (input.src.kind !== "solana" && !tx.to) return null;
  const receive = Number(raw) / 10 ** input.tokenOut.decimals;
  if (!(receive > 0)) return null;
  return {
    send: input.amount,
    receive,
    receiveSymbol: input.tokenOut.symbol,
    impact: input.amount > 0 ? (input.amount - receive) / input.amount : 0,
    tx: input.src.kind === "solana" ? { data: tx.data, encoding: "base64" } : { data: tx.data, to: tx.to, value: tx.value },
    srcKind: input.src.kind,
    venue: body.tool ? `LI.FI · ${body.tool}` : "LI.FI",
    hops: lifiHops(body.includedSteps, body.tool || "LI.FI"),
    cut: "",
  };
}

async function mayanLane(input: Parameters<typeof quoteBridge>[0]): Promise<BridgeQuote | null> {
  if (input.src.id !== "solana" || input.tokenIn.symbol !== "USDC" || input.tokenOut.symbol !== "USDC") return null;
  if (input.amount < 5 || input.amount > 5000) return null;
  const lane = input.dst.id === "bnb" ? "bsc" : input.dst.id;
  const quoted = await mayanQuote({ data: { lane, amount: input.amount } }).catch(() => null);
  if (!quoted || !(quoted.out > 0)) return null;
  return {
    send: input.amount,
    receive: quoted.out,
    receiveSymbol: "USDC",
    impact: input.amount > 0 ? (input.amount - quoted.out) / input.amount : 0,
    tx: { data: "" },
    srcKind: "solana",
    venue: `Mayan · ${quoted.route}`,
    hops: [quoted.route || "Mayan Swift"],
    mayan: { quote: quoted.quote, at: quoted.quotedAt, dest: input.recipient },
    cut: "",
  };
}

async function relayQuote(input: Parameters<typeof quoteBridge>[0], atoms: bigint): Promise<BridgeQuote | null> {
  const destinationChainId = RELAY_ID[input.dst.id];
  if (!destinationChainId) return null;
  const res = await fetch("https://api.relay.link/quote/v2", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      user: input.sender,
      recipient: input.recipient,
      originChainId: RELAY_SOL,
      destinationChainId,
      originCurrency: input.tokenIn.address,
      destinationCurrency: input.tokenOut.address,
      amount: atoms.toString(),
      tradeType: "EXACT_INPUT",
    }),
    signal: AbortSignal.timeout(12_000),
  });
  const body = (await res.json()) as {
    message?: string;
    details?: { currencyOut?: { amount?: string } };
    steps?: Array<{ items?: Array<{ data?: { instructions?: RelayIx[]; addressLookupTableAddresses?: string[] } }> }>;
  };
  const raw = body.details?.currencyOut?.amount;
  const data = body.steps?.[0]?.items?.[0]?.data;
  if (!res.ok || !raw || !data?.instructions?.length) return null;
  const receive = Number(raw) / 10 ** input.tokenOut.decimals;
  if (!(receive > 0)) return null;
  const packed = await compileRelay(data.instructions, data.addressLookupTableAddresses || [], input.sender);
  return {
    send: input.amount,
    receive,
    receiveSymbol: input.tokenOut.symbol,
    impact: input.amount > 0 ? (input.amount - receive) / input.amount : 0,
    tx: { data: packed, encoding: "base64" },
    srcKind: "solana",
    venue: "Relay",
    hops: [hop("Relay solver", input.tokenIn.symbol, input.tokenOut.symbol)],
    cut: "",
  };
}

type RelayIx = { programId?: string; data?: string; keys?: Array<{ pubkey?: string; isSigner?: boolean; isWritable?: boolean }> };

async function compileRelay(instructions: RelayIx[], tables: string[], payer: string): Promise<string> {
  const ixs = instructions.map((ix) => {
    if (!ix.programId || !ix.data) throw new Error("Relay left an instruction incomplete.");
    return new TransactionInstruction({
      programId: new PublicKey(ix.programId),
      keys: (ix.keys || []).map((key) => ({
        pubkey: new PublicKey(key.pubkey || ""),
        isSigner: Boolean(key.isSigner),
        isWritable: Boolean(key.isWritable),
      })),
      data: Buffer.from(ix.data, "hex"),
    });
  });
  const alts: AddressLookupTableAccount[] = [];
  for (const addr of tables) {
    const info = (await rpc("getAccountInfo", [addr, { encoding: "base64" }])) as { value?: { data?: [string, string] } } | null;
    const b64 = info?.value?.data?.[0];
    if (!b64) throw new Error("Relay's lookup table did not load.");
    alts.push(new AddressLookupTableAccount({ key: new PublicKey(addr), state: AddressLookupTableAccount.deserialize(Buffer.from(b64, "base64")) }));
  }
  const block = (await rpc("getLatestBlockhash", [{ commitment: "confirmed" }])) as { value?: { blockhash?: string } } | null;
  const blockhash = block?.value?.blockhash;
  if (!blockhash) throw new Error("No blockhash for the Relay order.");
  const message = new TransactionMessage({ payerKey: new PublicKey(payer), recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(alts);
  return Buffer.from(new VersionedTransaction(message).serialize()).toString("base64");
}

async function debridgeQuote(input: Parameters<typeof quoteBridge>[0], atoms: bigint): Promise<BridgeQuote> {
  const affiliate = bridgeAffiliate();
  const qs = new URLSearchParams({
    srcChainId: String(input.src.chainId),
    srcChainTokenIn: input.tokenIn.address,
    srcChainTokenInAmount: atoms.toString(),
    dstChainId: String(input.dst.chainId),
    dstChainTokenOut: input.tokenOut.address,
    dstChainTokenOutRecipient: input.recipient,
    srcChainOrderAuthorityAddress: input.sender,
    dstChainOrderAuthorityAddress: input.recipient,
  });
  if (affiliate) {
    qs.set("affiliateFeePercent", affiliate.percent);
    qs.set("affiliateFeeRecipient", affiliate.wallet);
  }
  const first = await ask(qs);
  const quoted = first.ok ? first : await ask(clean(qs));
  const body = quoted.body;
  if (!body.tx?.data) throw new Error(body.errorMessage || "deBridge did not quote that route.");
  const out = body.estimation?.dstChainTokenOut;
  const dec = out?.decimals ?? input.tokenOut.decimals;
  const receive = Number(out?.amount || "0") / 10 ** dec;
  const cut = !affiliate
    ? "No Senda fee on this bridge. The gap is deBridge."
    : first.ok
      ? "deBridge keeps 4 bps for this desk. The other 4 bps was not added."
      : "The affiliate quote was refused, so this one has no desk fee.";
  return {
    send: input.amount,
    receive,
    receiveSymbol: out?.symbol || input.tokenOut.symbol,
    impact: Number(body.usdPriceImpact) || 0,
    tx: { data: body.tx.data, to: body.tx.to, value: body.tx.value, encoding: "hex" },
    srcKind: input.src.kind,
    venue: "deBridge",
    hops: [hop("deBridge solver", input.tokenIn.symbol, out?.symbol || input.tokenOut.symbol)],
    cut,
  };
}

function clean(qs: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(qs);
  next.delete("affiliateFeePercent");
  next.delete("affiliateFeeRecipient");
  return next;
}

async function ask(qs: URLSearchParams): Promise<{ ok: boolean; body: Raw }> {
  const res = await fetch(`${CREATE}?${qs.toString()}`, { headers: { accept: "application/json" } });
  const body = (await res.json()) as Raw;
  return { ok: res.ok && !!body.tx?.data, body };
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith("0x") ? hex.slice(2) : hex;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export async function signBridge(quote: BridgeQuote, from: string): Promise<string> {
  if (quote.sameUnit && quote.receive < quote.send * 0.95) {
    throw new Error(`That route only returns about ${quote.receive.toFixed(2)} ${quote.receiveSymbol}. A stablecoin quote more than 5% light is not sent.`);
  }
  if (quote.mayan) return signMayan(quote.mayan.quote, from, quote.mayan.dest, quote.mayan.at);
  if (quote.srcKind === "solana") {
    if (!globalThis.Buffer) globalThis.Buffer = Buffer;
    const tx = VersionedTransaction.deserialize(quote.tx.encoding === "base64" ? Buffer.from(quote.tx.data, "base64") : hexToBytes(quote.tx.data));
    return sendVersioned(tx);
  }
  const w = window as unknown as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> }; phantom?: { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } } };
  const provider = w.phantom?.ethereum || w.ethereum;
  if (!provider || !quote.tx.to) throw new Error("An Ethereum wallet has to sign this side.");
  const hash = await provider.request({
    method: "eth_sendTransaction",
    params: [{ from, to: quote.tx.to, data: quote.tx.data, value: quote.tx.value || "0x0" }],
  });
  if (typeof hash !== "string") throw new Error("The wallet did not return a transaction.");
  return hash;
}
