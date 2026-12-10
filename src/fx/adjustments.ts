import { effect, numberParam, n, defaults } from './definition';
import { curve, lut, matrix, saturationMatrix } from './color';
import { clamp } from './surface';
import type { Surface } from './types';
const amount = numberParam('amount', 'Amount', -1, 1, 0);
const baseAdjustments = [
  effect(
    'adjust.exposure',
    'Exposure',
    'Adjust colors',
    (s, d, p) =>
      lut(
        s,
        d,
        curve((v) => v * 2 ** (2 * n(p, 'amount'))),
      ),
    [amount],
    'preserve',
    'adjustment',
  ),
  effect(
    'adjust.contrast',
    'Contrast',
    'Adjust colors',
    (s, d, p) =>
      lut(
        s,
        d,
        curve((v) => (v - 0.5) * 2 ** (2 * n(p, 'amount')) + 0.5),
      ),
    [amount],
    'preserve',
    'adjustment',
  ),
  effect(
    'adjust.saturation',
    'Saturation',
    'Adjust colors',
    (s, d, p) => matrix(s, d, saturationMatrix(1 + n(p, 'amount'))),
    [amount],
    'preserve',
    'adjustment',
  ),
  effect(
    'adjust.temperature',
    'Temperature',
    'Adjust colors',
    (s, d, p) => {
      const v = n(p, 'amount');
      matrix(s, d, [1, 0, 0, 32 * v, 0, 1, 0, 6 * v, 0, 0, 1, -32 * v]);
    },
    [amount],
    'preserve',
    'adjustment',
  ),
  effect(
    'adjust.transparency',
    'Transparency',
    'Adjust colors',
    (s, d, p) => {
      d.data.set(s.data);
      const v = n(p, 'amount');
      for (let i = 3; i < s.data.length; i += 4) {
        const a = s.data[i]!;
        d.data[i] = v < 0 ? a * (1 + v) : a > 0 ? a + (255 - a) * v : 0;
      }
    },
    [amount],
    'modify',
    'adjustment',
  ),
] as const;

/** A tone curve that moves only the part of the range a weight function selects (0 amount = identity). */
const zone = (weight: (v: number) => number, reach: number) => (a: number) =>
  curve((v) => v + a * reach * weight(v));
const adj = (
  id: string,
  name: string,
  run: Parameters<typeof effect>[3],
  alpha: Parameters<typeof effect>[5] = 'preserve',
) => effect(id, name, 'Adjust colors', run, [amount], alpha, 'adjustment');
/** Hue turned by amount x 180 degrees (a rotation of the colour wheel in RGB). */
function hueMatrix(turn: number): readonly number[] {
  const r = (turn * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r);
  return [
    0.213 + c * 0.787 - s * 0.213,
    0.715 - c * 0.715 - s * 0.715,
    0.072 - c * 0.072 + s * 0.928,
    0,
    0.213 - c * 0.213 + s * 0.143,
    0.715 + c * 0.285 + s * 0.14,
    0.072 - c * 0.072 - s * 0.283,
    0,
    0.213 - c * 0.213 - s * 0.787,
    0.715 - c * 0.715 + s * 0.715,
    0.072 + c * 0.928 + s * 0.072,
    0,
  ];
}
/** Sharpen (positive) or soften (negative) with the four neighbours of each pixel. */
function sharpness(src: Surface, dst: Surface, a: number): void {
  const { width: w, height: h } = src;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = (y * w + Math.max(0, x - 1)) * 4,
        r = (y * w + Math.min(w - 1, x + 1)) * 4,
        u = (Math.max(0, y - 1) * w + x) * 4,
        d = (Math.min(h - 1, y + 1) * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const mean =
          (src.data[l + c]! +
            src.data[r + c]! +
            src.data[u + c]! +
            src.data[d + c]!) /
          4;
        dst.data[i + c] =
          src.data[i + c]! + (src.data[i + c]! - mean) * 1.5 * a;
      }
      dst.data[i + 3] = src.data[i + 3]!;
    }
}
const smooth = (x: number) => {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
};
/** The ten adjustments added for the Canva-style Adjust panel (M14). */
export const moreAdjustments = [
  adj('adjust.brightness', 'Brightness', (s, d, p) =>
    lut(
      s,
      d,
      curve((v) => v + 0.5 * n(p, 'amount')),
    ),
  ),
  adj('adjust.highlights', 'Highlights', (s, d, p) =>
    lut(s, d, zone((v) => smooth((v - 0.4) / 0.6), 0.4)(n(p, 'amount'))),
  ),
  adj('adjust.shadows', 'Shadows', (s, d, p) =>
    lut(s, d, zone((v) => smooth((0.6 - v) / 0.6), 0.4)(n(p, 'amount'))),
  ),
  adj('adjust.whites', 'Whites', (s, d, p) =>
    lut(s, d, zone((v) => smooth((v - 0.7) / 0.3), 0.3)(n(p, 'amount'))),
  ),
  adj('adjust.blacks', 'Blacks', (s, d, p) =>
    lut(s, d, zone((v) => smooth((0.3 - v) / 0.3), 0.3)(n(p, 'amount'))),
  ),
  adj('adjust.tint', 'Tint', (s, d, p) => {
    const v = n(p, 'amount');
    matrix(s, d, [1, 0, 0, 12 * v, 0, 1, 0, -28 * v, 0, 0, 1, 12 * v]);
  }),
  adj('adjust.vibrance', 'Vibrance', (s, d, p) => {
    const a = n(p, 'amount');
    for (let i = 0; i < s.data.length; i += 4) {
      const r = s.data[i]!,
        g = s.data[i + 1]!,
        b = s.data[i + 2]!;
      const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
      const k = 1 + a * (1 - sat); // dull colours move most, vivid ones barely
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      d.data[i] = y + (r - y) * k;
      d.data[i + 1] = y + (g - y) * k;
      d.data[i + 2] = y + (b - y) * k;
      d.data[i + 3] = s.data[i + 3]!;
    }
  }),
  adj('adjust.hue', 'Hue', (s, d, p) =>
    matrix(s, d, hueMatrix(180 * n(p, 'amount'))),
  ),
  adj('adjust.fade', 'Fade', (s, d, p) => {
    const a = n(p, 'amount');
    lut(
      s,
      d,
      curve((v) => v + a * 0.3 * (1 - v)),
    );
  }),
  adj('adjust.sharpness', 'Sharpness', (s, d, p) =>
    sharpness(s, d, n(p, 'amount')),
  ),
] as const;
export const adjustments = [...baseAdjustments, ...moreAdjustments] as const;
export const adjustmentDefaults = adjustments.map((d) => ({
  id: d.id,
  params: defaults(d),
}));
export const blendModes = [
  ['normal', 'Normal', 'source-over'],
  ['darken', 'Darken', 'darken'],
  ['multiply', 'Multiply', 'multiply'],
  ['colour-burn', 'Colour burn', 'color-burn'],
  ['lighten', 'Lighten', 'lighten'],
  ['screen', 'Screen', 'screen'],
  ['colour-dodge', 'Colour dodge', 'color-dodge'],
  ['overlay', 'Overlay', 'overlay'],
  ['soft-light', 'Soft light', 'soft-light'],
  ['hard-light', 'Hard light', 'hard-light'],
  ['difference', 'Difference', 'difference'],
  ['exclusion', 'Exclusion', 'exclusion'],
  ['hue', 'Hue', 'hue'],
  ['saturation', 'Saturation', 'saturation'],
  ['colour', 'Colour', 'color'],
  ['luminosity', 'Luminosity', 'luminosity'],
].map(([id, name, operation]) => ({
  id: 'blend.' + id!,
  name: name!,
  operation: operation!,
}));
export function fadeAlpha(
  t: number,
  duration: number,
  fadeIn: number,
  fadeOut: number,
): number {
  if (![t, duration, fadeIn, fadeOut].every(Number.isFinite))
    throw new RangeError('Fade arguments must be finite');
  if (duration <= 0 || t < 0 || t > duration) return 0;
  const a = Math.min(duration / 2, Math.max(0, fadeIn)),
    b = Math.min(duration / 2, Math.max(0, fadeOut));
  return Math.min(a > 0 ? t / a : 1, b > 0 ? (duration - t) / b : 1, 1);
}
