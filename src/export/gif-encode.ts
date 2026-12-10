// M14: animated GIF export. Pure: RGBA frames in, a GIF89a file out. A fixed
// 252-colour palette (6 red x 7 green x 6 blue levels) with ordered dithering,
// so the same frames always give the same bytes and nothing is analysed twice.
export const GIF_MAX_SIDE = 1280;
export const GIF_FPS = [8, 10, 12, 15, 20] as const;

const R = 6,
  G = 7,
  B = 6;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** The global palette: 252 colours then four black padding entries (256 total). */
export function gifPalette(): Uint8Array {
  const p = new Uint8Array(256 * 3);
  let i = 0;
  for (let r = 0; r < R; r++)
    for (let g = 0; g < G; g++)
      for (let b = 0; b < B; b++) {
        p[i++] = Math.round((r * 255) / (R - 1));
        p[i++] = Math.round((g * 255) / (G - 1));
        p[i++] = Math.round((b * 255) / (B - 1));
      }
  return p;
}

/** RGBA to palette indices with a 4x4 ordered dither. */
export function quantize(
  rgba: ArrayLike<number>,
  width: number,
  height: number,
): Uint8Array {
  if (rgba.length !== width * height * 4)
    throw new RangeError('The pixels do not match the size');
  const out = new Uint8Array(width * height);
  const level = (v: number, n: number, t: number) =>
    Math.max(0, Math.min(n - 1, Math.floor((v / 255) * (n - 1) + t)));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const t = (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;
      const i = (y * width + x) * 4;
      out[y * width + x] =
        level(rgba[i]!, R, t) * G * B +
        level(rgba[i + 1]!, G, t) * B +
        level(rgba[i + 2]!, B, t);
    }
  return out;
}

/** GIF's variable-width LZW (minimum code size 8). */
export function lzw(indices: Uint8Array): Uint8Array {
  const CLEAR = 256,
    END = 257;
  const out: number[] = [];
  let cur = 0,
    bits = 0;
  const emit = (code: number, size: number) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      out.push(cur & 255);
      cur >>>= 8;
      bits -= 8;
    }
  };
  let table = new Map<number, number>();
  let next = 258,
    size = 9;
  emit(CLEAR, size);
  let prefix = -1;
  for (const k of indices) {
    if (prefix < 0) {
      prefix = k;
      continue;
    }
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit !== undefined) {
      prefix = hit;
      continue;
    }
    emit(prefix, size);
    if (next < 4096) {
      table.set(key, next++);
      if (next > 1 << size && size < 12) size++;
    } else {
      emit(CLEAR, size);
      table = new Map();
      next = 258;
      size = 9;
    }
    prefix = k;
  }
  if (prefix >= 0) emit(prefix, size);
  emit(END, size);
  if (bits > 0) out.push(cur & 255);
  return Uint8Array.from(out);
}

export class GifEncoder {
  private readonly chunks: Uint8Array[] = [];
  private frames = 0;
  private done = false;
  constructor(
    readonly width: number,
    readonly height: number,
    options: { loop?: number } = {},
  ) {
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width > GIF_MAX_SIDE ||
      height > GIF_MAX_SIDE
    )
      throw new RangeError(`A GIF side is 1 to ${GIF_MAX_SIDE} pixels`);
    const loop = options.loop ?? 0; // 0 = forever
    const head = new Uint8Array(13);
    [...'GIF89a'].forEach((c, i) => (head[i] = c.charCodeAt(0)));
    head[6] = width & 255;
    head[7] = width >> 8;
    head[8] = height & 255;
    head[9] = height >> 8;
    head[10] = 0xf7; // global palette, 8 bits, 256 entries
    this.chunks.push(head, gifPalette());
    this.chunks.push(
      Uint8Array.from([
        0x21,
        0xff,
        0x0b,
        ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)),
        3,
        1,
        loop & 255,
        loop >> 8,
        0,
      ]),
    );
  }
  /** `delayCs` is the time the frame shows, in hundredths of a second (at least 2). */
  addFrame(rgba: ArrayLike<number>, delayCs: number): void {
    if (this.done) throw new Error('The GIF is already finished');
    const delay = Math.max(2, Math.min(65535, Math.round(delayCs)));
    const control = Uint8Array.from([
      0x21,
      0xf9,
      4,
      0x08,
      delay & 255,
      delay >> 8,
      0,
      0,
    ]);
    const desc = Uint8Array.from([
      0x2c,
      0,
      0,
      0,
      0,
      this.width & 255,
      this.width >> 8,
      this.height & 255,
      this.height >> 8,
      0,
    ]);
    const data = lzw(quantize(rgba, this.width, this.height));
    this.chunks.push(control, desc, Uint8Array.from([8]));
    for (let i = 0; i < data.length; i += 255) {
      const part = data.subarray(i, i + 255);
      this.chunks.push(Uint8Array.from([part.length]), part);
    }
    this.chunks.push(Uint8Array.from([0]));
    this.frames++;
  }
  get frameCount(): number {
    return this.frames;
  }
  finish(): Uint8Array {
    if (this.done) throw new Error('The GIF is already finished');
    if (!this.frames) throw new Error('A GIF needs at least one frame');
    this.done = true;
    this.chunks.push(Uint8Array.from([0x3b]));
    const total = this.chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}
