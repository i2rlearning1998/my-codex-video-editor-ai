import { expect, it } from 'vitest';
import {
  GifEncoder,
  gifPalette,
  lzw,
  quantize,
} from '../../src/export/gif-encode';
import { encodeWav } from '../../src/export/wav';

// A reference LZW decoder (GIF flavour) to prove the encoder's output reads back.
function unlzw(data: Uint8Array): number[] {
  let at = 0,
    cur = 0,
    bits = 0;
  const read = (n: number) => {
    while (bits < n) {
      cur |= (data[at++] ?? 0) << bits;
      bits += 8;
    }
    const v = cur & ((1 << n) - 1);
    cur >>>= n;
    bits -= n;
    return v;
  };
  let table: number[][] = [];
  const reset = () => {
    table = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : []));
  };
  reset();
  let size = 9,
    prev: number[] | null = null;
  const out: number[] = [];
  for (;;) {
    const code = read(size);
    if (code === 256) {
      reset();
      size = 9;
      prev = null;
      continue;
    }
    if (code === 257) return out;
    let entry: number[];
    if (code < table.length) entry = table[code]!;
    else entry = [...prev!, prev![0]!];
    out.push(...entry);
    if (prev) table.push([...prev, entry[0]!]);
    if (table.length === 1 << size && size < 12) size++;
    prev = entry;
  }
}

it('LZW reads back exactly, for flat, noisy and table-filling data', () => {
  const flat = new Uint8Array(5000).fill(7);
  let seed = 3;
  const rnd = () =>
    ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 16) & 255;
  const noisy = Uint8Array.from({ length: 20000 }, rnd);
  for (const input of [flat, noisy, Uint8Array.from([1]), Uint8Array.from([])])
    expect(unlzw(lzw(input))).toEqual([...input]);
});
it('the palette has 256 entries and quantizing keeps colours close', () => {
  expect(gifPalette()).toHaveLength(768);
  const px = Uint8ClampedArray.from([
    255, 0, 0, 255, 0, 0, 255, 255, 12, 200, 90, 255, 128, 128, 128, 255,
  ]);
  const idx = quantize(px, 2, 2);
  const pal = gifPalette();
  for (let i = 0; i < 4; i++)
    for (let c = 0; c < 3; c++)
      expect(
        Math.abs(pal[idx[i]! * 3 + c]! - px[i * 4 + c]!),
      ).toBeLessThanOrEqual(64);
  expect(() => quantize(px, 3, 3)).toThrow();
});
it('a two-frame GIF has the right header, loop block, frames and trailer', () => {
  const g = new GifEncoder(4, 2);
  const frame = (v: number) =>
    Uint8ClampedArray.from({ length: 4 * 2 * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : v,
    );
  g.addFrame(frame(0), 8);
  g.addFrame(frame(255), 1); // too small a delay is raised to 2
  const bytes = g.finish();
  expect(String.fromCharCode(...bytes.slice(0, 6))).toBe('GIF89a');
  expect(bytes[6]).toBe(4);
  expect(bytes[8]).toBe(2);
  expect(bytes[bytes.length - 1]).toBe(0x3b);
  const text = String.fromCharCode(...bytes);
  expect(text).toContain('NETSCAPE2.0');
  expect(text.split('\x21\xf9\x04').length - 1).toBe(2); // two graphic control blocks
  expect(g.frameCount).toBe(2);
  expect(() => g.addFrame(frame(1), 5)).toThrow();
  expect(() => new GifEncoder(0, 5)).toThrow();
  expect(() => new GifEncoder(5000, 5)).toThrow();
  expect(() => new GifEncoder(2, 2).finish()).toThrow();
});
it('the same frames always give the same bytes', () => {
  const make = () => {
    const g = new GifEncoder(3, 3);
    g.addFrame(
      Uint8ClampedArray.from({ length: 36 }, (_, i) => (i * 7) & 255),
      10,
    );
    return g.finish();
  };
  expect(make()).toEqual(make());
});
it('a WAV file has a correct header, length and clipped samples', () => {
  const l = Float32Array.from([0, 0.5, -0.5, 2, -2, NaN]);
  const r = Float32Array.from([0, 0, 0, 0, 0, 0]);
  const wav = encodeWav([l, r], 48000);
  const v = new DataView(wav.buffer);
  expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
  expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
  expect(v.getUint16(22, true)).toBe(2);
  expect(v.getUint32(24, true)).toBe(48000);
  expect(v.getUint32(40, true)).toBe(6 * 2 * 2);
  expect(wav.length).toBe(44 + 6 * 2 * 2);
  expect(v.getInt16(44 + 1 * 4, true)).toBe(16384);
  expect(v.getInt16(44 + 3 * 4, true)).toBe(32767);
  expect(v.getInt16(44 + 4 * 4, true)).toBe(-32768);
  expect(v.getInt16(44 + 5 * 4, true)).toBe(0);
  expect(() => encodeWav([], 48000)).toThrow();
  expect(() => encodeWav([l, new Float32Array(2)], 48000)).toThrow();
});
