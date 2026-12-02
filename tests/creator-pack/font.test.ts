// Studio M1: `font` is a Creator Pack item type. The file travels in the
// pack; static checks refuse files that are not the font they claim; the
// editor installs it through the same font manager as the owner's fonts.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { checkPack, itemSchema, ITEM_KINDS } from '../../src/creator-pack';
import { checkFontFile, fontBytes } from '../../src/creator-pack/font';
import { createCreatorFontSync } from '../../src/ui/creator-fonts';
import type { CreatorEntry } from '../../src/library/creator-library';

const woff2 = readFileSync(new URL('./tiny-font.woff2', import.meta.url));
const b64 = woff2.toString('base64');
const item = (
  data: unknown = {
    file: { mime: 'font/woff2', base64: b64 },
    license: { name: 'SIL OFL 1.1', credit: 'Inter' },
  },
) => ({
  id: 'inter-tiny',
  name: { en: 'Inter Tiny', hi: 'इंटर टाइनी' },
  tags: ['font'],
  type: 'font',
  data,
});
const pack = (items: unknown[]) => ({
  format: 'creator-pack',
  version: 1,
  pack: {
    id: 'font-pack',
    name: { en: 'f', hi: 'फ' },
    version: 1,
    author: 'ai',
    createdWith: 'codex',
  },
  items,
});
const options = { fxCatalog: [], knownLibraryIds: [] };

describe('Creator Pack font item', () => {
  it('[SM1-030] font is an item kind; a good font passes the pack check', () => {
    expect(ITEM_KINDS).toContain('font');
    const r = checkPack(pack([item()]), options);
    expect(r.items[0]).toMatchObject({ status: 'ok', type: 'font' });
    expect(fontBytes(itemSchema.parse(item()).data as never).length).toBe(
      woff2.length,
    );
  });

  it('[SM1-031] rejects a file that is not the font it claims, bad base64, a missing licence and extra fields', () => {
    const lie = checkPack(
      pack([
        item({
          file: { mime: 'font/ttf', base64: b64 },
          license: { name: 'x' },
        }),
      ]),
      options,
    );
    expect(lie.items[0]!.status).toBe('rejected');
    expect(lie.report).toMatch(/not a font\/ttf font/);
    const junk = Buffer.from('this is not a font file at all').toString(
      'base64',
    );
    expect(
      checkPack(
        pack([
          item({
            file: { mime: 'font/woff2', base64: junk },
            license: { name: 'x' },
          }),
        ]),
        options,
      ).items[0]!.status,
    ).toBe('rejected');
    expect(
      checkPack(
        pack([
          item({
            file: { mime: 'font/woff2', base64: '%%%%' },
            license: { name: 'x' },
          }),
        ]),
        options,
      ).items[0]!.status,
    ).toBe('rejected');
    expect(
      checkPack(
        pack([item({ file: { mime: 'font/woff2', base64: b64 } })]),
        options,
      ).items[0]!.status,
    ).toBe('rejected');
    expect(
      checkPack(
        pack([
          item({
            file: { mime: 'font/woff2', base64: b64, url: 'https://x' },
            license: { name: 'x' },
          }),
        ]),
        options,
      ).items[0]!.status,
    ).toBe('rejected');
    expect(() =>
      checkFontFile({
        file: { mime: 'font/woff2', base64: 'AAAA' + 'A'.repeat(12) },
        license: { name: 'x' },
      }),
    ).toThrow();
  });

  it('[SM1-032] pack fonts are installed once through the font manager, and a failed install is retried later', async () => {
    const entry = (key: string): CreatorEntry => ({
      key,
      packId: 'font-pack',
      packName: { en: 'f' },
      packVersion: 1,
      item: itemSchema.parse(item()),
      name: 'Inter Tiny',
      addedAt: '2026-12-02T00:00:00.000Z',
    });
    const install = vi
      .fn<(name: string, bytes: ArrayBuffer) => Promise<string | null>>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue('Inter Tiny');
    const sync = createCreatorFontSync(install);
    const list = [entry('font-pack/inter-tiny')];
    expect(await sync.sync(list)).toBe(false); // failed: nothing joined
    expect(await sync.sync(list)).toBe(true); // retried, now installed
    expect(await sync.sync(list)).toBe(false); // already installed: no repeat
    expect(install).toHaveBeenCalledTimes(2);
    expect(install.mock.calls[1]![0]).toBe('Inter Tiny');
    expect(install.mock.calls[1]![1].byteLength).toBe(woff2.length);
  });
});
