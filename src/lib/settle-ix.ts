/** The work account. A buy moves USDC inside the settle program. Jupiter is not in this instruction. */

import { PublicKey } from "@solana/web3.js";

export const SETTLE_PROGRAM_ID = "FAL9BxENMTA4zubme3jRqFWbAUuJyhmFnxSzSx3qiiKE";
export const SETTLE_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SETTLE_TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const SETTLE_ATA = "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL";
export const WORK_LEN = 155;
export const RECEIPT_LEN = 101;

export function splitUsdc(price: bigint, makerBps: number, parentBps: number): { maker: bigint; parent: bigint } {
  if (price <= 0n || makerBps + parentBps !== 10_000) throw new Error("The split has to add to 100%.");
  const maker = (price * BigInt(makerBps)) / 10_000n;
  const parent = price - maker;
  if (parentBps === 0 && parent !== 0n) throw new Error("The split has to add to 100%.");
  return { maker, parent };
}

export function nameBytes(name: string): Uint8Array {
  const clean = name.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,31}$/.test(clean)) throw new Error("The name is one line, 32 characters.");
  const out = new Uint8Array(32);
  out.set(new TextEncoder().encode(clean).slice(0, 32));
  return out;
}

export function workAddress(maker: PublicKey, name: Uint8Array, program = new PublicKey(SETTLE_PROGRAM_ID)): PublicKey {
  return PublicKey.findProgramAddressSync([Buffer.from("work"), maker.toBuffer(), name], program)[0];
}

export function receiptAddress(work: PublicKey, edition: number, program = new PublicKey(SETTLE_PROGRAM_ID)): PublicKey {
  const n = Buffer.alloc(4);
  n.writeUInt32LE(edition);
  return PublicKey.findProgramAddressSync([Buffer.from("edition"), work.toBuffer(), n], program)[0];
}

export function usdcAccount(owner: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [owner.toBuffer(), new PublicKey(SETTLE_TOKEN).toBuffer(), new PublicKey(SETTLE_USDC).toBuffer()],
    new PublicKey(SETTLE_ATA),
  )[0];
}

export function openData(input: { name: Uint8Array; hash: Uint8Array; price: bigint; makerBps: number; parentBps: number; parent: PublicKey }): Buffer {
  const data = Buffer.alloc(109);
  data[0] = 0;
  Buffer.from(input.hash).copy(data, 1, 0, 32);
  Buffer.from(input.name).copy(data, 33, 0, 32);
  data.writeBigUInt64LE(input.price, 65);
  data.writeUInt16LE(input.makerBps, 73);
  data.writeUInt16LE(input.parentBps, 75);
  input.parent.toBuffer().copy(data, 77);
  return data;
}

export function buyData(price: bigint): Buffer {
  const data = Buffer.alloc(9);
  data[0] = 1;
  data.writeBigUInt64LE(price, 1);
  return data;
}

export type WorkAccount = {
  maker: string;
  parent: string;
  price: bigint;
  makerBps: number;
  parentBps: number;
  editions: number;
  name: string;
  closed: boolean;
};

export function unpackWork(data: Uint8Array): WorkAccount | null {
  if (data.length < WORK_LEN) return null;
  const magic = String.fromCharCode(...data.subarray(0, 8));
  if (magic !== "SENDAWRK" || data[8] !== 1) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const nameRaw = data.subarray(122, 154);
  const end = nameRaw.indexOf(0);
  return {
    maker: new PublicKey(data.subarray(10, 42)).toBase58(),
    parent: new PublicKey(data.subarray(42, 74)).toBase58(),
    price: view.getBigUint64(74, true),
    makerBps: view.getUint16(82, true),
    parentBps: view.getUint16(84, true),
    editions: view.getUint32(86, true),
    name: new TextDecoder().decode(end === -1 ? nameRaw : nameRaw.subarray(0, end)),
    closed: data[154] === 1,
  };
}
