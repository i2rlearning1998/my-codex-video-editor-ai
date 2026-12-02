import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  createProviderRegistry,
  createSearchCache,
  createNetwork,
  retryAfter,
  searchCacheKey,
} from '../../src/providers';
import type { CacheEntry, Provider } from '../../src/providers';
afterEach(() => vi.useRealTimers());
describe('provider framework', () => {
  it('registry registers, lists, gets and filters kinds without claiming speech support', () => {
    const registry = createProviderRegistry();
    const p: Provider = {
      id: 'demo',
      name: 'Demo',
      kinds: ['stock-video'],
      requiresKey: false,
      keyFields: [],
      attribution: { text: 'Demo', url: '' },
      search: async () => ({ items: [], total: 0, nextPage: null }),
      getDownload: async () => {
        throw new Error('not used');
      },
    };
    registry.register(p);
    expect(registry.get('demo')).toBe(p);
    expect(registry.listByKind('stock-video')).toEqual([p]);
    expect(registry.listByKind('speech-tts')).toEqual([]);
    expect(registry.list()).toHaveLength(1);
    expect(() => registry.register(p)).toThrow();
  });
  it('cache persists across instances, expires exactly at TTL, returns isolated copies', async () => {
    let now = 0;
    const saved = new Map<string, CacheEntry>(),
      backend = {
        read: async (k: string) => saved.get(k),
        write: async (k: string, v: CacheEntry) => {
          saved.set(k, v);
        },
      };
    const cache = createSearchCache({ backend, now: () => now, ttlMs: 100 });
    await cache.set('key', { items: [1] });
    const got = (await cache.get('key')) as { items: number[] };
    got.items.push(2);
    expect(
      await createSearchCache({ backend, now: () => now }).get('key'),
    ).toEqual({ items: [1] });
    now = 100;
    expect(await cache.get('key')).toBeUndefined();
  });
  it('cache key excludes signal and distinguishes every search filter', () => {
    const base = { kind: 'stock-video' as const, query: 'sea' };
    const key = searchCacheKey('p', base);
    expect(
      searchCacheKey('p', { ...base, signal: new AbortController().signal }),
    ).toBe(key);
    for (const change of [
      { page: 2 },
      { perPage: 1 },
      { orientation: 'portrait' as const },
      { minWidth: 1 },
      { minDuration: 1 },
      { maxDuration: 2 },
    ])
      expect(searchCacheKey('p', { ...base, ...change })).not.toBe(key);
  });
  it('exponential fail-fast backoff and HTTP-date Retry-After do not sleep or retry', async () => {
    let now = 0;
    const fetch = vi.fn(async () => new Response('', { status: 429 })),
      net = createNetwork({ fetch, now: () => now });
    await expect(net.json('https://example.org')).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAt: 1000,
    });
    now = 1000;
    await expect(net.json('https://example.org')).rejects.toMatchObject({
      retryAt: 3000,
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(retryAfter('Thu, 01 Jan 1970 00:00:05 GMT', 0)).toBe(5000);
  });
  it('abort and timeout work even with a non-cooperative injectable fetch', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(() => new Promise<Response>(() => undefined)),
      net = createNetwork({ fetch, timeoutMs: 10 }),
      controller = new AbortController();
    const aborted = expect(
      net.json('https://example.org', { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'ABORTED' });
    controller.abort();
    await aborted;
    // FIX1 F2: a timeout says so (never "No internet").
    const timed = expect(net.json('https://example.org')).rejects.toMatchObject(
      { code: 'TIMEOUT' },
    );
    await vi.advanceTimersByTimeAsync(10);
    await timed;
  });
});
