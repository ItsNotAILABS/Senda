import assert from "node:assert/strict";
import test from "node:test";
import { extensionSymbol, metaplexNames, receivedMint, txLegs } from "./chain-scan.ts";

function putString(parts: number[], text: string) {
  const bytes = new TextEncoder().encode(text);
  parts.push(bytes.length, 0, 0, 0, ...bytes);
}

test("a Metaplex account yields the symbol, not the word Token", () => {
  const parts: number[] = [4, ...new Array(64).fill(0)];
  putString(parts, "Wrapped SOL");
  putString(parts, "SOL");
  const names = metaplexNames(Uint8Array.from(parts));
  assert.equal(names?.symbol, "SOL");
  assert.equal(names?.name, "Wrapped SOL");
});

test("token-2022 metadata is the symbol on the mint", () => {
  const symbol = extensionSymbol({
    value: { data: { parsed: { info: { extensions: [{ extension: "tokenMetadata", state: { symbol: "ANTHROPIC", name: "Anthropic" } }] } } } },
  });
  assert.equal(symbol, "ANTHROPIC");
});

test("a swap's received mint is the token that came in, and the fee is the chain fee", () => {
  const owner = "Owner11111111111111111111111111111111111";
  const mint = "Mint111111111111111111111111111111111111";
  const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  const tx = {
    transaction: { message: { accountKeys: [{ pubkey: owner, signer: true }] } },
    meta: {
      fee: 5000,
      preTokenBalances: [
        { owner, mint: usdc, uiTokenAmount: { uiAmount: 10 } },
        { owner, mint, uiTokenAmount: { uiAmount: 0 } },
      ],
      postTokenBalances: [
        { owner, mint: usdc, uiTokenAmount: { uiAmount: 9 } },
        { owner, mint, uiTokenAmount: { uiAmount: 4 } },
      ],
    },
  };
  assert.equal(receivedMint(tx), mint);
  const legs = txLegs(tx);
  assert.equal(legs.feeSol, 0.000005);
  assert.equal(legs.legs.find((leg) => leg.mint === mint)?.delta, 4);
});
