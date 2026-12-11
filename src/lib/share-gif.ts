/** A looping GIF in the palette this desk already uses. No image library. */

const PALETTE: [number, number, number][] = [
  [7, 8, 12],
  [19, 23, 34],
  [245, 247, 251],
  [214, 255, 74],
  [255, 93, 115],
  [111, 118, 138],
  [38, 166, 154],
  [239, 83, 80],
  [16, 19, 28],
  [42, 46, 57],
  [209, 212, 220],
  [0, 0, 0],
  [255, 255, 255],
  [90, 96, 112],
  [8, 10, 16],
  [214, 220, 232],
];

function nearest(r: number, g: number, b: number): number {
  let best = 0;
  let score = 1e9;
  for (let i = 0; i < PALETTE.length; i += 1) {
    const [pr, pg, pb] = PALETTE[i];
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < score) {
      score = d;
      best = i;
    }
  }
  return best;
}

function lzw(indices: Uint8Array, minCodeSize: number): number[] {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;
  let codeSize = minCodeSize + 1;
  let next = eoi + 1;
  const dict = new Map<string, number>();
  const out: number[] = [];
  let buf = 0;
  let bits = 0;
  const write = (code: number) => {
    buf |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(buf & 255);
      buf >>= 8;
      bits -= 8;
    }
  };
  const reset = () => {
    dict.clear();
    codeSize = minCodeSize + 1;
    next = eoi + 1;
    write(clear);
  };
  reset();
  let w = String.fromCharCode(indices[0] || 0);
  for (let i = 1; i < indices.length; i += 1) {
    const k = String.fromCharCode(indices[i]);
    const wk = w + k;
    if (dict.has(wk) || wk.length === 1) w = wk;
    else {
      write(w.length === 1 ? w.charCodeAt(0) : (dict.get(w) as number));
      dict.set(wk, next);
      next += 1;
      if (next === 4096) reset();
      else if (next === 1 << codeSize && codeSize < 12) codeSize += 1;
      w = k;
    }
  }
  write(w.length === 1 ? w.charCodeAt(0) : (dict.get(w) as number));
  write(eoi);
  if (bits > 0) out.push(buf & 255);
  return out;
}

function subBlocks(bytes: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += 255) {
    const chunk = bytes.slice(i, i + 255);
    out.push(chunk.length, ...chunk);
  }
  out.push(0);
  return out;
}

/** frames are RGBA, tightly packed, same width and height. */
export function encodeGif(frames: Uint8ClampedArray[], width: number, height: number, delayCs = 8): Uint8Array {
  const head: number[] = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, width & 255, (width >> 8) & 255, height & 255, (height >> 8) & 255, 0x87, 0, 0];
  for (const [r, g, b] of PALETTE) head.push(r, g, b);
  head.push(0x21, 0xff, 0x0b, ..."NETSCAPE2.0".split("").map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  const body: number[] = [];
  for (const frame of frames) {
    const idx = new Uint8Array(width * height);
    for (let p = 0, q = 0; p < frame.length; p += 4, q += 1) idx[q] = nearest(frame[p], frame[p + 1], frame[p + 2]);
    const packed = lzw(idx, 4);
    body.push(0x21, 0xf9, 4, 0x08, delayCs & 255, (delayCs >> 8) & 255, 0, 0);
    body.push(0x2c, 0, 0, 0, 0, width & 255, (width >> 8) & 255, height & 255, (height >> 8) & 255, 0, 4);
    body.push(...subBlocks(packed));
  }
  body.push(0x3b);
  return Uint8Array.from([...head, ...body]);
}
