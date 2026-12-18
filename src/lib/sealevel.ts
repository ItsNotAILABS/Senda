/**
 * Sealevel's rule, and nothing else.
 * A Solana program is sBPF, not WebAssembly. Agave executes the bytecode.
 * Two transactions share a wave only when one's write set misses the other's reads and writes.
 */

export type Lock = { id: string; read: string[]; write: string[] };

export function waves(batch: Lock[]): Lock[][] {
  const out: Lock[][] = [];
  for (const tx of batch) {
    const writes = new Set(tx.write);
    const reads = new Set(tx.read);
    let placed = false;
    for (const wave of out) {
      const busyWrite = new Set(wave.flatMap((row) => row.write));
      const busyRead = new Set(wave.flatMap((row) => row.read));
      const writeClash = [...writes].some((account) => busyWrite.has(account) || busyRead.has(account));
      const readClash = [...reads].some((account) => busyWrite.has(account));
      if (!writeClash && !readClash) {
        wave.push(tx);
        placed = true;
        break;
      }
    }
    if (!placed) out.push([tx]);
  }
  return out;
}
