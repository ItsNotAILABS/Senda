import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src");
registerHooks({
  resolve(specifier, context, nextResolve) {
    let base = null;
    if (specifier.startsWith("@/")) base = path.join(srcRoot, specifier.slice(2));
    else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && /\.tsx?$/.test(context.parentURL)) {
      base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (base) {
      for (const candidate of [base, base + ".ts", base + ".tsx"]) {
        if (existsSync(candidate) && /\.tsx?$/.test(candidate)) return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } = await import("@solana/web3.js");
const spl = await import("@solana/spl-token");
const { bindDflowTx } = await import("../src/lib/dflow-bind.ts");
const { formatUsd } = await import("../src/lib/sol-house.ts");

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL = "So11111111111111111111111111111111111111112";
const HIGGS = "DoVAVzViX8Bjy3r15nwikSaSbzE6dV4ovd28aWpJpump";
const TOKEN = spl.TOKEN_PROGRAM_ID.toBase58();
const TOKEN_2022 = spl.TOKEN_2022_PROGRAM_ID.toBase58();

function ata(mint, owner, program) {
  return spl.getAssociatedTokenAddressSync(new PublicKey(mint), owner, true, new PublicKey(program));
}

function buildTx(owner, accounts, outAmount) {
  const data = Buffer.concat([Buffer.from([1]), Buffer.from(u64(outAmount))]);
  const ix = new TransactionInstruction({
    programId: new PublicKey("DF1ow4tspfHX9JwWJsAb9epbkA8hmpSEAtxXy1V27QBH"),
    keys: accounts.map((k) => ({ pubkey: k, isSigner: false, isWritable: true })),
    data,
  });
  const msg = new TransactionMessage({ payerKey: owner, recentBlockhash: Keypair.generate().publicKey.toBase58(), instructions: [ix] }).compileToV0Message();
  return Buffer.from(new VersionedTransaction(msg).serialize()).toString("base64");
}

function u64(n) {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
}

function rpcFor(owners) {
  return async (method, params) => {
    assert.equal(method, "getAccountInfo");
    const owner = owners[params[0]];
    return owner ? { value: { owner } } : null;
  };
}

function input(owner, transaction, inputMint, outputMint) {
  return {
    quote: { outAmount: "5000000", inAmount: "5000000", otherAmountThreshold: "4975000", priceImpactPct: "0.1", inputMint, outputMint },
    transaction,
    owner: owner.toBase58(),
    inputMint,
    outputMint,
    amount: 5000000,
    jupiterOut: "4000000",
  };
}

test("a Token-2022 output account of this wallet passes the DFlow bind", async () => {
  const owner = Keypair.generate().publicKey;
  const source = ata(USDC, owner, TOKEN);
  const dest2022 = ata(HIGGS, owner, TOKEN_2022);
  assert.notEqual(dest2022.toBase58(), ata(HIGGS, owner, TOKEN).toBase58());
  const tx = buildTx(owner, [source, dest2022], 5000000);
  const bound = await bindDflowTx(input(owner, tx, USDC, HIGGS), rpcFor({ [USDC]: TOKEN, [HIGGS]: TOKEN_2022 }));
  assert.ok(bound instanceof VersionedTransaction);
});

test("a classic token output account of this wallet still passes", async () => {
  const owner = Keypair.generate().publicKey;
  const source = ata(USDC, owner, TOKEN);
  const dest = ata(SOL, owner, TOKEN);
  const tx = buildTx(owner, [source, dest], 5000000);
  const bound = await bindDflowTx(input(owner, tx, USDC, SOL), rpcFor({ [USDC]: TOKEN }));
  assert.ok(bound instanceof VersionedTransaction);
});

test("a Token-2022 source account of this wallet passes on a sell", async () => {
  const owner = Keypair.generate().publicKey;
  const source = ata(HIGGS, owner, TOKEN_2022);
  const dest = ata(USDC, owner, TOKEN);
  const tx = buildTx(owner, [source, dest], 5000000);
  const bound = await bindDflowTx(input(owner, tx, HIGGS, USDC), rpcFor({ [USDC]: TOKEN, [HIGGS]: TOKEN_2022 }));
  assert.ok(bound instanceof VersionedTransaction);
});

test("an output account that is not this wallet's still fails for a Token-2022 mint", async () => {
  const owner = Keypair.generate().publicKey;
  const stranger = Keypair.generate().publicKey;
  const source = ata(USDC, owner, TOKEN);
  const foreign = ata(HIGGS, stranger, TOKEN_2022);
  const tx = buildTx(owner, [source, foreign], 5000000);
  await assert.rejects(
    bindDflowTx(input(owner, tx, USDC, HIGGS), rpcFor({ [USDC]: TOKEN, [HIGGS]: TOKEN_2022 })),
    /The output account is not this wallet/,
  );
});

test("the classic-program address for a Token-2022 mint does not stand in for the wallet's Token-2022 account", async () => {
  const owner = Keypair.generate().publicKey;
  const source = ata(USDC, owner, TOKEN);
  const classicAddr = ata(HIGGS, owner, TOKEN);
  const tx = buildTx(owner, [source, classicAddr], 5000000);
  await assert.rejects(
    bindDflowTx(input(owner, tx, USDC, HIGGS), rpcFor({ [USDC]: TOKEN, [HIGGS]: TOKEN_2022 })),
    /The output account is not this wallet/,
  );
});

test("an output account that is not this wallet's still fails for a classic mint", async () => {
  const owner = Keypair.generate().publicKey;
  const stranger = Keypair.generate().publicKey;
  const source = ata(SOL, owner, TOKEN);
  const foreign = ata(USDC, stranger, TOKEN);
  const tx = buildTx(owner, [source, foreign], 5000000);
  await assert.rejects(
    bindDflowTx(input(owner, tx, SOL, USDC), rpcFor({ [USDC]: TOKEN })),
    /The output account is not this wallet/,
  );
});

test("a mint whose program cannot be read is refused", async () => {
  const owner = Keypair.generate().publicKey;
  const tx = buildTx(owner, [ata(USDC, owner, TOKEN), ata(HIGGS, owner, TOKEN_2022)], 5000000);
  await assert.rejects(bindDflowTx(input(owner, tx, USDC, HIGGS), rpcFor({ [USDC]: TOKEN })), /The mint account did not load/);
});

test("prices that two decimals showed as $0.00 now show their digits", () => {
  assert.equal(formatUsd(0.0000235), "$0.00002350");
  assert.equal(formatUsd(0.0049), "$0.004900");
  assert.equal(formatUsd(1.23e-7), "$0.0000001230");
  assert.equal(formatUsd(1.2e-9), "$0.000000001200");
});

test("prices that already displayed correctly are unchanged", () => {
  assert.equal(formatUsd(0), "—");
  assert.equal(formatUsd(0.005), "$0.01");
  assert.equal(formatUsd(0.0099), "$0.01");
  assert.equal(formatUsd(0.42), "$0.42");
  assert.equal(formatUsd(4.2), "$4.20");
  assert.equal(formatUsd(60.46), "$60.46");
  assert.equal(formatUsd(150.5), "$150.50");
  assert.equal(formatUsd(65432.1), "$65,432");
});
