// Land Senda-shaped USDC-checkout transactions on Edgenet with a local test mint (6 decimals).
import fs from 'node:fs';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import {
  address, appendTransactionMessageInstructions, createSolanaRpc, createTransactionMessage,
  createTypedSigner, generateKeyPairSigner, getBase64EncodedWireTransaction, getSignatureFromTransaction,
  getTransactionSize, pipe, setTransactionMessageConfig, setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash, signTransactionMessageWithSigners, ML_DSA_44_SIGNATURE_SCHEME,
} from '@solana/kit';
import { getCreateAccountInstruction } from '@solana-program/system';
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction,
  getInitializeMint2Instruction, getMintToCheckedInstruction, getMintSize, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { getAddMemoInstruction } from '@solana-program/memo';

const RPC_URL = 'https://edgenet.solana.com';
const rpc = createSolanaRpc(RPC_URL);
const call = async (m, p) => (await (await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: m, params: p }) })).json());
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CB = address('ComputeBudget111111111111111111111111111111');

const ed = await generateKeyPairSigner();
const mk = ml_dsa44.keygen();
const pq = await createTypedSigner({ publicKey: mk.publicKey, scheme: ML_DSA_44_SIGNATURE_SCHEME, sign: (m, c) => ml_dsa44.sign(m, mk.secretKey, { context: c }) });
const mintKp = await generateKeyPairSigner();
const destKp = await generateKeyPairSigner();
const refKp = await generateKeyPairSigner();
for (const a of [ed.address, pq.address]) if (((await call('getBalance',[a])).result?.value ?? 0) < 100_000_000) await call('requestAirdrop', [a, 1_000_000_000]);
await sleep(8000);

async function sendLegacy(payer, signers, ixs, label) {
  const { value: bh } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  let m = pipe(createTransactionMessage({ version: 'legacy' }), tx => setTransactionMessageFeePayerSigner(payer, tx), tx => setTransactionMessageLifetimeUsingBlockhash(bh, tx), tx => appendTransactionMessageInstructions(ixs, tx));
  const tx = await signTransactionMessageWithSigners(m);
  const r = await call('sendTransaction', [getBase64EncodedWireTransaction(tx), { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  console.log('setup', label, r.result ?? JSON.stringify(r.error).slice(0, 300));
  await sleep(6000);
  return r.result;
}
const ata = async owner => (await findAssociatedTokenPda({ owner, tokenProgram: TOKEN_PROGRAM_ADDRESS, mint: mintKp.address }))[0];

// 1. create mint (legacy, Ed25519)
const mintSize = getMintSize();
const rent = (await call('getMinimumBalanceForRentExemption', [mintSize])).result;
await sendLegacy(ed, null, [
  getCreateAccountInstruction({ payer: ed, newAccount: mintKp, lamports: rent, space: mintSize, programAddress: TOKEN_PROGRAM_ADDRESS }),
  getInitializeMint2Instruction({ mint: mintKp.address, decimals: 6, mintAuthority: ed.address }),
], 'create mint');
// 2. create ATAs for pq, ed, dest and fund pq + ed
const pqAta = await ata(pq.address), edAta = await ata(ed.address), destAta = await ata(destKp.address);
await sendLegacy(ed, null, [
  getCreateAssociatedTokenIdempotentInstruction({ payer: ed, ata: pqAta, owner: pq.address, mint: mintKp.address }),
  getCreateAssociatedTokenIdempotentInstruction({ payer: ed, ata: edAta, owner: ed.address, mint: mintKp.address }),
  getMintToCheckedInstruction({ mint: mintKp.address, token: pqAta, mintAuthority: ed, amount: 100_000_000n, decimals: 6 }),
  getMintToCheckedInstruction({ mint: mintKp.address, token: edAta, mintAuthority: ed, amount: 100_000_000n, decimals: 6 }),
  ...(process.env.PRECREATE_DEST ? [getCreateAssociatedTokenIdempotentInstruction({ payer: ed, ata: destAta, owner: destKp.address, mint: mintKp.address })] : []),
], 'atas + mint tokens');
console.log('mint', mintKp.address, 'pq', pq.address, 'ed', ed.address);

function cuPriceIx() { const d = new Uint8Array(9); d[0] = 3; new DataView(d.buffer).setBigUint64(1, 1000n, true); return { programAddress: CB, accounts: [], data: d }; }
const memoStr = 'Senda USDC 1.00 ref=' + refKp.address;
function checkout(payer, src, withAta) {
  const tc = getTransferCheckedInstruction({ source: src, mint: mintKp.address, destination: destAta, authority: payer, amount: 1_000_000n, decimals: 6 });
  const memo = { ...getAddMemoInstruction({ memo: memoStr, signers: [payer] }), programAddress: address('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr') };
  const memoRef = memo;
  const ixs = [cuPriceIx()];
  if (withAta) ixs.push(getCreateAssociatedTokenIdempotentInstruction({ payer, ata: destAta, owner: destKp.address, mint: mintKp.address }));
  ixs.push(tc, memoRef);
  return ixs;
}
async function build(version, payer, ixs) {
  const { value: bh } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  let m = pipe(createTransactionMessage({ version }), tx => setTransactionMessageFeePayerSigner(payer, tx), tx => setTransactionMessageLifetimeUsingBlockhash(bh, tx));
  if (version === 2) m = setTransactionMessageConfig({ computeUnitLimit: 200_000, loadedAccountsDataSizeLimit: 10 * 1024 * 1024 }, m);
  m = appendTransactionMessageInstructions(ixs, m);
  return signTransactionMessageWithSigners(m);
}
const results = [];
const tries = [
  ['usdc_checkout_new_dest_ata', 'v2+ML-DSA-44', pq, pqAta, 2, true],
  ['usdc_checkout', 'v2+ML-DSA-44', pq, pqAta, 2, false],
  ['usdc_checkout', 'v2+Ed25519', ed, edAta, 2, false],
  ['usdc_checkout', 'legacy+Ed25519', ed, edAta, 'legacy', false],
];
for (const [shape, variant, payer, src, version, withAta] of tries) {
  const tx = await build(version, payer, checkout(payer, src, withAta));
  const b64 = getBase64EncodedWireTransaction(tx);
  { const b=Buffer.from(b64,'base64'); console.log('wire', shape, variant, 'len', b.length, 'head', b.subarray(0,44).toString('hex'), 'tail40', b.subarray(b.length-(variant.includes('ML-DSA')?3734:65)-24).subarray(0,24).toString('hex')); }
  fs.writeFileSync('wire-' + shape + '-' + variant.replace(/[+]/g,'_') + '.b64', b64);
  const sim = await call('simulateTransaction', [b64, { encoding: 'base64', commitment: 'confirmed', sigVerify: true }]);
  const send = await call('sendTransaction', [b64, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
  console.log('simlogs', shape, variant, JSON.stringify(sim.result?.value?.logs ?? sim.error));
  results.push({ shape, variant, bytes: getTransactionSize(tx), b64chars: b64.length, id: getSignatureFromTransaction(tx), simErr: sim.result?.value?.err ?? sim.error ?? null, simUnits: sim.result?.value?.unitsConsumed ?? null, send: send.result ?? null, sendErr: send.error ? send.error.message : null });
  console.log(JSON.stringify(results.at(-1)));
  await sleep(3000);
}
await sleep(12000);
for (const l of results) {
  if (!l.send) continue;
  const g = await call('getTransaction', [l.send, { encoding: 'base64', commitment: 'confirmed', maxSupportedTransactionVersion: 2 }]);
  const raw = g.result?.transaction?.[0];
  l.chainBytes = raw ? Buffer.from(raw, 'base64').length : null;
  l.version = g.result?.version; l.fee = g.result?.meta?.fee; l.chainErr = g.result?.meta?.err; l.slot = g.result?.slot;
  l.status = (await call('getSignatureStatuses', [[l.send], { searchTransactionHistory: true }])).result?.value?.[0]?.confirmationStatus;
  l.tokenDelta = JSON.stringify((g.result?.meta?.postTokenBalances ?? []).map(b => b.uiTokenAmount.uiAmountString));
  console.log(JSON.stringify(l));
}
console.log('dest token balance', JSON.stringify((await call('getTokenAccountBalance', [destAta])).result?.value?.uiAmountString));
fs.writeFileSync('landed-checkout.json', JSON.stringify(results, null, 1));
