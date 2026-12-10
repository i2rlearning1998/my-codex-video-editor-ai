import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { adjustments, getAdjustment, surface } from '../../src/fx';
import { fxData } from '../../src/ai-spec/catalogs/data';
// M14: the Adjust panel grew from 5 to 15 controls (Canva's Adjust list).
const ctx = { time: 0, duration: 4, seed: 1, width: 3, height: 1 };
const KEYS = [
  'exposure',
  'contrast',
  'saturation',
  'temperature',
  'transparency',
  'brightness',
  'highlights',
  'shadows',
  'whites',
  'blacks',
  'tint',
  'vibrance',
  'hue',
  'fade',
  'sharpness',
];
const px = (...c: number[]) => {
  const s = surface(3, 1);
  s.data.set(c);
  return s;
};
const run = (
  key: string,
  amount: number,
  s = px(40, 90, 160, 255, 128, 128, 128, 255, 230, 220, 40, 255),
) => {
  const out = surface(3, 1);
  getAdjustment(`adjust.${key}`)!.apply(s, out, { amount }, ctx);
  return out.data;
};
it('there are fifteen adjustments, each named, translated and in the AI catalog', () => {
  expect(adjustments.map((a) => a.id)).toEqual(KEYS.map((k) => `adjust.${k}`));
  const en = JSON.parse(readFileSync('src/i18n/locales/en.json', 'utf8'));
  const hi = JSON.parse(readFileSync('src/i18n/locales/hi.json', 'utf8'));
  for (const k of KEYS) {
    expect(en[`fx.adjust.${k}`], k).toBeTruthy();
    expect(hi[`fx.adjust.${k}`], k).toBeTruthy();
    if (k !== 'transparency') {
      expect(en[`right.adjust.${k}`], k).toBeTruthy();
      expect(hi[`right.adjust.${k}`], k).toBeTruthy();
    }
    expect(
      fxData.some((d) => d.id === `adjust.${k}`),
      k,
    ).toBe(true);
  }
});
it('every new control does nothing at 0 and something at both ends', () => {
  const base = px(40, 90, 160, 255, 128, 128, 128, 255, 230, 220, 40, 255);
  for (const k of KEYS.slice(5)) {
    expect([...run(k, 0)], k).toEqual([...base.data]);
    const hi = [...run(k, 1)],
      lo = [...run(k, -1)];
    expect(hi, k + ' +').not.toEqual([...base.data]);
    expect(lo, k + ' -').not.toEqual([...base.data]);
    for (let i = 3; i < 12; i += 4) expect(hi[i], k).toBe(255); // alpha is never touched
  }
});
it('each control moves what its name says', () => {
  const d = (k: string, a: number, i = 0) => run(k, a)[i]!;
  expect(d('brightness', 0.5, 0)).toBeGreaterThan(40);
  expect(d('brightness', -0.5, 0)).toBeLessThan(40);
  // highlights change a bright pixel far more than a dark one
  const bright = Math.abs(run('highlights', 1)[8]! - 230);
  const dark = Math.abs(run('highlights', 1)[0]! - 40);
  expect(bright).toBeGreaterThan(dark * 3);
  // shadows the other way round
  expect(Math.abs(run('shadows', 1)[0]! - 40)).toBeGreaterThan(
    Math.abs(run('shadows', 1)[8]! - 230) * 3,
  );
  expect(run('blacks', 1)[0]).toBeGreaterThan(40);
  expect(run('whites', -1)[8]).toBeLessThan(230);
  // tint: positive is magenta (green down), negative is green
  expect(run('tint', 1)[1]).toBeLessThan(90);
  expect(run('tint', -1)[1]).toBeGreaterThan(90);
  // fade lifts the dark end
  expect(run('fade', 1)[0]).toBeGreaterThan(40);
  // hue 180 degrees turns red into cyan-ish: the red channel falls on a red pixel
  const red = px(220, 20, 20, 255, 0, 0, 0, 255, 0, 0, 0, 255);
  const out = surface(3, 1);
  getAdjustment('adjust.hue')!.apply(red, out, { amount: 1 }, ctx);
  expect(out.data[0]).toBeLessThan(120);
  expect(out.data[2]).toBeGreaterThan(20);
  // vibrance helps a dull colour more than a vivid one
  const dull = px(120, 110, 100, 255, 250, 10, 10, 255, 0, 0, 0, 255);
  const v = surface(3, 1);
  getAdjustment('adjust.vibrance')!.apply(dull, v, { amount: 1 }, ctx);
  const gainDull = Math.abs(v.data[0]! - v.data[2]!) - 20;
  const gainVivid = Math.abs(v.data[4]! - v.data[5]!) - 240;
  expect(gainDull).toBeGreaterThan(5);
  expect(gainVivid).toBeLessThan(gainDull);
});
it('sharpness sharpens a bright spot and softens with a negative value', () => {
  const spot = px(0, 0, 0, 255, 160, 160, 160, 255, 0, 0, 0, 255);
  expect(run('sharpness', 1, spot)[4]).toBeGreaterThan(160);
  expect(run('sharpness', -1, spot)[4]).toBeLessThan(160);
  expect(run('sharpness', 1, spot)[7]).toBe(255);
});
