/** One Buffer for the browser. The head used to install a stub whose alloc() returned a bare Uint8Array. web3.js then did realBuffer.copy(that) while padding a public key and threw "argument should be a Buffer". */

import { Buffer } from "buffer";

type Buf = typeof Buffer;

let installed = false;

export function installSendBuffer(): Buf {
  const real = Buffer;
  if (!installed) {
    installed = true;
    const isBuffer = real.isBuffer.bind(real);
    real.isBuffer = ((value: unknown) => isBuffer(value) || value instanceof Uint8Array) as Buf["isBuffer"];
    const copy = real.prototype.copy;
    real.prototype.copy = function copyInto(this: Uint8Array, target: Uint8Array, targetStart?: number, start?: number, end?: number) {
      if (target instanceof Uint8Array && !isBuffer(target)) {
        const from = start || 0;
        const to = end == null ? this.length : end;
        const at = targetStart || 0;
        const slice = this.subarray(from, Math.min(to, this.length));
        const room = Math.max(0, target.length - at);
        const take = slice.subarray(0, room);
        target.set(take, at);
        return take.length;
      }
      return copy.call(this, target, targetStart, start, end);
    } as Buf["prototype"]["copy"];
  }
  const g = globalThis as typeof globalThis & { Buffer?: Buf };
  g.Buffer = real;
  return real;
}

installSendBuffer();
