import { afterEach, describe, expect, it } from 'vitest';
import { hostApi, resetHostApi, setHostApi } from '../src/host-api';
import type { HostApi } from '../src/host-api';

afterEach(resetHostApi);

describe('host-api doors', () => {
  it('standalone: no user, no cloud, empty library, no tools', async () => {
    const h = hostApi();
    expect(h.host.userId()).toBeNull();
    expect(h.host.cloudEnabled()).toBe(false);
    expect(await h.library.query({ kind: 'graphic' })).toEqual({
      items: [],
      nextPage: null,
    });
    expect(await h.tools.list()).toEqual([]);
    expect((await h.tools.estimate('x', {})).allowed).toBe(false);
    await expect(h.tools.run('x', {})).rejects.toThrow(/not available/);
  });

  it('a plugged-in host receives the context the editor passes', async () => {
    const seen: unknown[] = [];
    const base = hostApi();
    const plugged: HostApi = {
      ...base,
      library: {
        ...base.library,
        query: (q) => {
          seen.push(q.context);
          return Promise.resolve({ items: [], nextPage: null });
        },
      },
    };
    setHostApi(plugged);
    await hostApi().library.query({
      kind: 'graphic',
      context: { category: 'presentation', type: 'pitch-deck' },
    });
    expect(seen).toEqual([{ category: 'presentation', type: 'pitch-deck' }]);
  });
});
