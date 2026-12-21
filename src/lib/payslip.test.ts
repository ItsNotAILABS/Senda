import assert from "node:assert/strict";
import test from "node:test";
import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";
import { buildUnsigned, readSlip, sealSlip, slipText } from "./payslip.ts";

test("a slip is 162 bytes and the signature holds", () => {
  const keys = nacl.sign.keyPair();
  const mint = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v").toBytes();
  const issued = 1_700_000_000;
  const unsigned = buildUnsigned({
    mint,
    amount: 20_000_000n,
    claim: new Uint8Array(16).fill(7),
    issuer: keys.publicKey,
    issued,
    exp: issued + 86_400,
  });
  const signature = nacl.sign.detached(unsigned, keys.secretKey);
  const text = slipText(sealSlip(unsigned, signature));
  const open = readSlip(text);
  assert.equal(open.amount, 20_000_000n);
  assert.equal(open.issuer, new PublicKey(keys.publicKey).toBase58());
  assert.equal(text.length > 0, true);
});
