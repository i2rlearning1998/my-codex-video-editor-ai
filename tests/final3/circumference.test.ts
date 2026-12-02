import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Asset } from '../../src/core';
import {
  buildVideoFromPlan,
  validatePlan,
  type MediaCandidate,
  type PlanBuildDeps,
} from '../../src/video-plan';

// SM1: the owner's real "Circumference" plans (v8, v9) must import without
// errors. Media and voice are stubbed here; the real-Chrome import with real
// images and narration is listed as NOT verified in VERIFY.md.
const read = (name: string) =>
  readFileSync(`tests/fixtures/circumference/${name}.json`, 'utf8');
const asset = (id: string, type: Asset['type'], extra: Partial<Asset> = {}) =>
  ({
    id,
    name: `${id}.bin`,
    type,
    source: { kind: 'local', reference: `media/${id}` },
    metadata: { mimeType: 'application/octet-stream', size: 10 },
    ...extra,
  }) as unknown as Asset;
const deps = (): PlanBuildDeps => ({
  resolve: {
    local: () => [],
    stock: async (query, type): Promise<MediaCandidate[]> => [
      {
        key: `mock:${query.replace(/\W+/g, '-')}`,
        source: 'stock',
        kind: type === 'video' ? 'video' : 'image',
        title: query,
        tags: query.split(' '),
        width: 1920,
        height: 1080,
      },
    ],
  },
  importCandidate: async (candidate) =>
    asset(
      `media-${candidate.key.replace(/\W+/g, '').slice(-24)}`,
      candidate.kind,
      {
        width: 1920,
        height: 1080,
      } as Partial<Asset>,
    ),
  voice: async (text: string) => {
    const words = text.split(/\s+/);
    return {
      asset: asset(`media-voice${text.length}`, 'audio', {
        duration: words.length * 0.5,
      }),
      duration: words.length * 0.5,
      words: words.map((word, i) => ({
        text: word,
        start: i * 0.5,
        end: i * 0.5 + 0.45,
      })),
    };
  },
  sound: async (query, kind) => ({
    asset: asset(`media-${kind}${query.length}`, 'audio', { duration: 30 }),
    duration: 30,
  }),
});
const count = (list: { children?: unknown[] }[]): number =>
  list.reduce(
    (sum, layer) => sum + 1 + count((layer.children ?? []) as never),
    0,
  );

async function importPlan(name: string) {
  expect(validatePlan(read(name)).ok).toBe(true);
  const result = await buildVideoFromPlan(read(name), deps());
  expect(result.errors).toEqual([]);
  return result.project!.compositions.reduce(
    (sum, c) => sum + count(c.layers as never),
    0,
  );
}

describe('[SM1-060] the Circumference plans', { timeout: 120_000 }, () => {
  it('[SM1-060] plan v8 validates and builds 89 layers without errors', async () => {
    expect(await importPlan('v8')).toBe(89);
  });
  it('[SM1-060] plan v9 validates and builds 89 layers without errors', async () => {
    expect(await importPlan('v9')).toBe(89);
  });
});
