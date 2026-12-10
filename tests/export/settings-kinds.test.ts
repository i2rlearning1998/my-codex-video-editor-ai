import { expect, it } from 'vitest';
import {
  audioSettings,
  defaultSettings,
  gifSettings,
  safeFileName,
  validateSettings,
} from '../../src/export/settings';

const comp = { width: 1920, height: 1080, fps: 30, duration: 20 };
const base = () => defaultSettings(comp, 'My video.gif');
it('a GIF is small, 12 fps, and its name loses the extension', () => {
  const g = gifSettings(base());
  expect(g.kind).toBe('gif');
  expect(Math.max(g.width, g.height)).toBe(640);
  expect(g.width % 2).toBe(0);
  expect(g.fps).toBe(12);
  expect(validateSettings(g, 20).fileName).toBe('My video');
  expect(safeFileName('a.wav')).toBe('a');
});
it('a GIF over 30 seconds, over 30 fps or over 1280 px is refused in words', () => {
  const long = { ...gifSettings(base()), end: 31 };
  expect(() => validateSettings(long, 40)).toThrow(/30 seconds/);
  expect(() =>
    validateSettings({ ...gifSettings(base()), fps: 60 }, 20),
  ).toThrow(/30 frames/);
  expect(() =>
    validateSettings({ ...gifSettings(base()), width: 1920 }, 20),
  ).toThrow(/1280/);
});
it('sound only needs no picture size but still needs a real range', () => {
  const a = audioSettings({ ...base(), width: 15, height: 7 });
  expect(validateSettings(a, 20).kind).toBe('audio');
  expect(() => validateSettings({ ...a, end: a.start }, 20)).toThrow(/range/);
  expect(() => validateSettings({ ...a, kind: 'zip' as never }, 20)).toThrow(
    /kind/,
  );
});
it('a plain video export is checked exactly as before', () => {
  expect(() => validateSettings({ ...base(), width: 15 }, 20)).toThrow(/even/);
  expect(validateSettings(base(), 20).kind).toBeUndefined();
});
