// Bounded Edgenet ML-DSA spike for Senda. Ephemeral keys only; never printed or saved.
import fs from 'node:fs';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import {
  address, appendTransactionMessageInstructions, createSolanaRpc, createTransactionMessage,
  createTypedSigner, generateKeyPairSigner, getAddressEncoder, getBase64EncodedWireTransaction,
  getProgramDerivedAddress, getSignatureFromTransaction, getTransactionEncoder, getTransactionSize,
  pipe, setTransactionMessageConfig, setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash, signTransactionMessageWithSigners,
  ML_DSA_44_SIGNATURE_SCHEME,
} from '@solana/kit';
import { getTransferSolInstruction } from '@solana-program/system';
import { findAssociatedTokenPda, getCreateAssociatedTokenIdempotentInstruction, getTransferCheckedInstruction, TOKEN_PROGRAM_ADDRESS } from '@solana-program/token';
import { getAddMemoInstruction } from '@solana-program/memo';

const RPC_URL = 'https://edgenet.solana.com';
const rpc = createSolanaRpc(RPC_URL);
const LAND = process.env.LAND === '1';
const enc = getAddressEncoder();
const USDC = address('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v');
const CB = address('ComputeBudget111111111111111111111111111111');

async function rpcCall(method, params) {
  const res = await fetch(RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  return res.json();
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

const ed = await generateKeyPairSigner();
const ed2 = await generateKeyPairSigner();
const mk = ml_dsa44.keygen();
const pq = await createTypedSigner({ publicKey: mk.publicKey, scheme: ML_DSA_44_SIGNATURE_SCHEME,
  sign: (m, c) => ml_dsa44.sign(m, mk.secretKey, { context: c }) });
const destKp = await generateKeyPairSigner();
const DEST = destKp.address;
const refKp = await generateKeyPairSigner();

const treasuryProgram = (await generateKeyPairSigner()).address;
async function ata(owner, mint = USDC) { return (await findAssociatedTokenPda({ owner, tokenProgram: TOKEN_PROGRAM_ADDRESS, mint }))[0]; }
async function pda(seeds, program) { return (await getProgramDerivedAddress({ programAddress: program, seeds }))[0]; }

function cuPriceIx() {
  const d = new Uint8Array(9); d[0] = 3; new DataView(d.buffer).setBigUint64(1, 1000n, true);
  return { programAddress: CB, accounts: [], data: d };
}
const memoStr = 'Senda USDC 1.00 ref=' + refKp.address;

async function shapes(payer) {
  const P = payer.address;
  const src = await ata(P), dst = await ata(DEST);
  const feeDestKp = await generateKeyPairSigner(); const feeDest = await ata(feeDestKp.address);
  const transferChecked = getTransferCheckedInstruction({ source: src, mint: USDC, destination: dst, authority: payer, amount: 1_000_000n, decimals: 6 });
  const ataCreate = getCreateAssociatedTokenIdempotentInstruction({ payer, ata: dst, owner: DEST, mint: USDC });
  const memo = getAddMemoInstruction({ memo: memoStr, signers: [payer] });
  const memoWithRef = { ...memo, accounts: [...memo.accounts, { address: refKp.address, role: 0 }] };
  const out = {};
  out.sol_transfer = [getTransferSolInstruction({ source: payer, destination: DEST, amount: 1_000_000n })];
  out.usdc_checkout = [cuPriceIx(), transferChecked, memoWithRef];
  out.usdc_checkout_new_dest_ata = [cuPriceIx(), ataCreate, transferChecked, memoWithRef];
  out.usdc_checkout_new_ata_desk_fee = [cuPriceIx(), ataCreate, transferChecked, memoWithRef,
    getTransferCheckedInstruction({ source: src, mint: USDC, destination: feeDest, authority: payer, amount: 10_000n, decimals: 6 })];
  for (const n of [2, 6]) {
    const a = [cuPriceIx()], b = [cuPriceIx()];
    for (let i = 0; i < n; i++) {
      const r = (await generateKeyPairSigner()).address; const d = await ata(r);
      a.push(getTransferCheckedInstruction({ source: src, mint: USDC, destination: d, authority: payer, amount: 1_000_000n, decimals: 6 }));
      b.push(getCreateAssociatedTokenIdempotentInstruction({ payer, ata: d, owner: r, mint: USDC }));
      b.push(getTransferCheckedInstruction({ source: src, mint: USDC, destination: d, authority: payer, amount: 1_000_000n, decimals: 6 }));
    }
    out['usdc_batch_' + n + '_existing_atas'] = a;
    out['usdc_batch_' + n + '_new_atas'] = b;
  }
  out.x402_exact_usdc = [cuPriceIx(), transferChecked];
  const treasury = await pda([new TextEncoder().encode('treasury'), enc.encode(ed2.address), enc.encode(USDC), new Uint8Array(8)], treasuryProgram);
  const allowlist = await pda([new TextEncoder().encode('allowlist'), enc.encode(treasury)], treasuryProgram);
  const vault = await ata(treasury);
  const data = new Uint8Array(56); data.set([0,1,2,3,4,5,6,7], 0); new DataView(data.buffer).setBigUint64(8, 10_000n, true); new DataView(data.buffer).setBigUint64(16, 1n, true); data.set(enc.encode(DEST), 24);
  out.treasury_spend_to = [{ programAddress: treasuryProgram, accounts: [
    { address: P, role: 2 }, { address: treasury, role: 1 }, { address: allowlist, role: 0 }, { address: USDC, role: 0 },
    { address: vault, role: 1 }, { address: dst, role: 1 }, { address: TOKEN_PROGRAM_ADDRESS, role: 0 }], data }];
  return out;
}

async function build(version, payer, ixs, bh) {
  let m = pipe(
    createTransactionMessage({ version }),
    tx => setTransactionMessageFeePayerSigner(payer, tx),
    tx => setTransactionMessageLifetimeUsingBlockhash(bh, tx),
  );
  if (version === 2) m = setTransactionMessageConfig({ computeUnitLimit: 200_000, loadedAccountsDataSizeLimit: 256 * 1024 }, m);
  m = appendTransactionMessageInstructions(ixs, m);
  return signTransactionMessageWithSigners(m);
}

const { value: bh } = await rpc.getLatestBlockhash().send();
const rows = [];
const wires = {};
for (const [label, payer, version] of [['legacy+Ed25519', ed, 'legacy'], ['v2+Ed25519', ed, 2], ['v2+ML-DSA-44', pq, 2]]) {
  const sh = await shapes(payer);
  for (const [name, ixs] of Object.entries(sh)) {
    const tx = await build(version, payer, ixs, bh);
    const bytes = getTransactionEncoder().encode(tx);
    rows.push({ shape: name, variant: label, bytes: getTransactionSize(tx), id: getSignatureFromTransaction(tx) });
    wires[name + '|' + label] = { b64: getBase64EncodedWireTransaction(tx), head: Array.from(bytes.slice(0, 4)), len: bytes.length };
  }
}
{
  let m = pipe(createTransactionMessage({ version: 2 }), tx => setTransactionMessageFeePayerSigner(pq, tx), tx => setTransactionMessageLifetimeUsingBlockhash(bh, tx));
  m = setTransactionMessageConfig({ computeUnitLimit: 200_000, loadedAccountsDataSizeLimit: 256 * 1024 }, m);
  m = appendTransactionMessageInstructions([getTransferSolInstruction({ source: ed, destination: DEST, amount: 1_000_000n })], m);
  const tx = await signTransactionMessageWithSigners(m);
  rows.push({ shape: 'sponsored_sol_transfer(ML-DSA fee payer + Ed25519 sender)', variant: 'v2+ML-DSA-44+Ed25519', bytes: getTransactionSize(tx), id: getSignatureFromTransaction(tx) });
}
fs.writeFileSync('sizes.json', JSON.stringify({ rows, wires }, null, 1));
console.table(rows.map(r => ({ shape: r.shape, variant: r.variant, bytes: r.bytes })));
console.log('pq addr', pq.address, 'bump', pq.bump, 'ed addr', ed.address);

if (LAND) {
  for (const a of [ed.address, pq.address]) {
    const bal = (await rpcCall('getBalance', [a])).result?.value ?? 0;
    if (bal < 100_000_000) { const r = await rpcCall('requestAirdrop', [a, 1_000_000_000]); console.log('airdrop', a, JSON.stringify(r.result ?? r.error)); }
  }
  await sleep(8000);
  console.log('balances', (await rpcCall('getBalance', [ed.address])).result?.value, (await rpcCall('getBalance', [pq.address])).result?.value);
  const landed = [];
  const { value: bh2 } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send();
  const tries = [
    ['sol_transfer', 'legacy+Ed25519', ed, 'legacy'],
    ['sol_transfer', 'v2+Ed25519', ed, 2],
    ['sol_transfer', 'v2+ML-DSA-44', pq, 2],
    ['usdc_checkout', 'v2+ML-DSA-44', pq, 2],
    ['usdc_checkout', 'legacy+Ed25519', ed, 'legacy'],
    ['treasury_spend_to', 'v2+ML-DSA-44', pq, 2],
  ];
  for (const [name, label, payer, version] of tries) {
    const sh = await shapes(payer);
    const tx = await build(version, payer, sh[name], bh2);
    const b64 = getBase64EncodedWireTransaction(tx);
    const id = getSignatureFromTransaction(tx);
    const sim = await rpcCall('simulateTransaction', [b64, { encoding: 'base64', commitment: 'confirmed', sigVerify: true }]);
    const send = await rpcCall('sendTransaction', [b64, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
    landed.push({ shape: name, variant: label, bytes: getTransactionSize(tx), id, simErr: sim.result?.value?.err ?? sim.error ?? null, simUnits: sim.result?.value?.unitsConsumed ?? null, send: send.result ?? null, sendErr: send.error ?? null });
    console.log(JSON.stringify(landed.at(-1)));
  }
  await sleep(15000);
  for (const l of landed) {
    if (!l.send) continue;
    const st = await rpcCall('getSignatureStatuses', [[l.send], { searchTransactionHistory: true }]);
    l.status = st.result?.value?.[0] ?? st.error;
    for (const mv of [2, 0]) {
      const g = await rpcCall('getTransaction', [l.send, { encoding: 'base64', commitment: 'confirmed', maxSupportedTransactionVersion: mv }]);
      const raw = g.result?.transaction?.[0];
      l['read_v' + mv] = g.error ? 'error: ' + g.error.message : (g.result ? 'ok version=' + JSON.stringify(g.result.version) + ' bytes=' + (raw ? Buffer.from(raw, 'base64').length : '?') : 'null');
      if (raw && mv === 2) l.chainBytes = Buffer.from(raw, 'base64').length;
      if (g.result && mv === 2) { l.fee = g.result.meta?.fee; l.chainErr = g.result.meta?.err; l.slot = g.result.slot; }
    }
    console.log(JSON.stringify(l));
  }
  fs.writeFileSync('landed.json', JSON.stringify(landed, null, 1));
}
