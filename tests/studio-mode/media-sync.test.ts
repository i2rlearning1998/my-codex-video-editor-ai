import { describe, expect, it, vi } from 'vitest';

const files = new Map<string, Blob>();
vi.mock('../../src/media/store', () => ({
  openMediaStore: async () => ({
    kind: 'memory',
    has: async (k: string) => files.has(k),
    read: async (k: string) => files.get(k) ?? null,
    write: async (k: string, b: Blob) => void files.set(k, b),
    remove: async () => undefined,
    keys: async () => [...files.keys()],
  }),
}));

import { hydrateMedia, pushMedia } from '../../src/studio-mode/media-sync';

const FP = 'a'.repeat(32);
const project = {
  assets: [
    {
      name: 'x.png',
      source: { kind: 'local', reference: `media/${FP}` },
      metadata: { fileName: 'x.png', mimeType: 'image/png' },
    },
    {
      name: 'gone',
      source: { kind: 'local', reference: `media/${'b'.repeat(32)}` },
      metadata: { removed: true },
    },
  ],
};

function fakeCloud(have: Record<string, Blob> = {}) {
  const sent: string[] = [];
  return {
    sent,
    hasMedia: async (f: string[]) => new Set(f.filter((x) => x in have)),
    uploadMedia: async (f: string, b: Blob) => {
      have[f] = b;
      sent.push(f);
    },
    downloadMedia: async (f: string) => {
      if (!(f in have)) throw new Error('nope');
      return have[f]!;
    },
  } as never;
}

describe('Studio media sync', () => {
  it('sends the files the Core does not have, once, and skips removed assets', async () => {
    files.clear();
    files.set(`media/${FP}`, new Blob(['png'], { type: 'image/png' }));
    const cloud = fakeCloud();
    expect(await pushMedia(project, cloud)).toBe(1);
    expect(await pushMedia(project, cloud)).toBe(0);
  });
  it('fetches the files this browser is missing before the editor opens', async () => {
    files.clear();
    const cloud = fakeCloud({ [FP]: new Blob(['png']) });
    expect(await hydrateMedia(JSON.stringify(project), cloud)).toBe(1);
    expect(files.has(`media/${FP}`)).toBe(true);
    expect(await hydrateMedia(JSON.stringify(project), cloud)).toBe(0);
  });
  it('leaves a file the Core does not have to the reconnect step', async () => {
    files.clear();
    expect(await hydrateMedia(JSON.stringify(project), fakeCloud())).toBe(0);
    expect(await hydrateMedia('not json', fakeCloud())).toBe(0);
  });
});
