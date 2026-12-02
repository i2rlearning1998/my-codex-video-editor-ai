// Studio M1: library items follow the open template's category and type.
import { afterEach, describe, expect, it } from 'vitest';
import { contextScore, rankByContext } from '../../src/library/context';
import { scoped, setShowAll, scopeHasSwitch } from '../../src/library/scope';
import { hostApi, resetHostApi, setHostApi } from '../../src/host-api';
import { catalogLibrarySource } from '../../src/library-client/door';
import { LibraryClient } from '../../src/library-client/client';
import { MemoryCache } from '../../src/library-client/cache';
import { MemoryMediaStore } from '../../src/media/store';

const item = (id: string, ...tags: string[]) => ({ id, tags });
const all = [
  item('anywhere'),
  item('video-only', 'for:video'),
  item('deck-pitch', 'for:presentation/pitch-deck'),
  item('deck-any', 'for:presentation'),
  item('deck-wedding', 'for:presentation/wedding'),
];

afterEach(() => {
  setShowAll(false);
  resetHostApi();
});

describe('context-aware library', () => {
  it('[SM1-020] scores exact type 2, category 1, everywhere 1, other 0', () => {
    const ctx = { category: 'presentation', type: 'pitch-deck' };
    expect(contextScore(['for:presentation/pitch-deck'], ctx)).toBe(2);
    expect(contextScore(['for:presentation'], ctx)).toBe(1);
    expect(contextScore([], ctx)).toBe(1);
    expect(contextScore(['for:video'], ctx)).toBe(0);
    expect(contextScore(['for:presentation/wedding'], ctx)).toBe(0);
    expect(contextScore(['for:Presentation/Pitch-Deck'], ctx)).toBe(2);
  });

  it('[SM1-021] lists matching items first, hides the rest, and "all" shows everything in the original order', () => {
    const ctx = { category: 'presentation', type: 'pitch-deck' };
    expect(rankByContext(all, ctx).map((i) => i.id)).toEqual([
      'deck-pitch',
      'anywhere',
      'deck-any',
    ]);
    expect(rankByContext(all, ctx, true).map((i) => i.id)).toEqual(
      all.map((i) => i.id),
    );
    // No context (a plain editor): nothing is filtered.
    expect(rankByContext(all, undefined)).toHaveLength(all.length);
  });

  it('[SM1-022] the panels read the host context; "Show all" lifts the filter and the switch shows only when a type is known', () => {
    expect(scopeHasSwitch()).toBe(false);
    expect(scoped(all)).toHaveLength(all.length);
    const base = hostApi();
    setHostApi({
      ...base,
      host: {
        ...base.host,
        libraryContext: () => ({ category: 'presentation', type: 'wedding' }),
      },
    });
    expect(scopeHasSwitch()).toBe(true);
    expect(scoped(all).map((i) => i.id)).toEqual([
      'deck-wedding',
      'anywhere',
      'deck-any',
    ]);
    setShowAll(true);
    expect(scoped(all)).toHaveLength(all.length);
  });

  it('[SM1-023] the standalone catalog door lists baseline sounds by query, by text, in pages, and fetches a file', async () => {
    const dir = (await import('node:path')).resolve('public/library-baseline');
    const { readFileSync, existsSync } = await import('node:fs');
    const BASE = 'https://editor.test/library-baseline/';
    const fetcher = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (!url.startsWith(BASE)) throw new TypeError('Failed to fetch');
      const file = `${dir}/${url.slice(BASE.length)}`;
      return existsSync(file)
        ? new Response(readFileSync(file))
        : new Response(null, { status: 404 });
    }) as typeof fetch;
    const client = new LibraryClient({
      url: null,
      baselineUrl: BASE,
      publicKey: '',
      cache: Promise.resolve(new MemoryCache()),
      media: Promise.resolve(new MemoryMediaStore()),
      fetch: fetcher,
    });
    const source = catalogLibrarySource(client);
    const page = await source.query({ kind: 'sound' });
    expect(page.items).toHaveLength(12);
    expect(page.nextPage).toBeNull();
    expect(page.items.every((e) => e.kind === 'sound')).toBe(true);
    const word = page.items[0]!.title.split(' ')[0]!.toLowerCase();
    const found = await source.query({ kind: 'sound', text: word });
    expect(found.items.length).toBeGreaterThan(0);
    expect(
      (await source.query({ kind: 'sound', text: 'zzzz-nothing' })).items,
    ).toHaveLength(0);
    const blob = await source.fetch(page.items[0]!.id);
    expect(blob.size).toBeGreaterThan(0);
    await expect(source.fetch('no-such-entry')).rejects.toThrow(/not found/);
  });
});
