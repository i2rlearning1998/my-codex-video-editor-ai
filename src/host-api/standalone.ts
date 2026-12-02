import type { HostApi } from './types';
import { emptyCatalog } from '../library/empty-catalog';

// The default when nobody plugs Studio in: no account, no cloud, nothing
// served. It answers honestly ("not available") and never throws on list().
const unavailable = (what: string) => () =>
  Promise.reject(new Error(`${what} is not available in this build`));

export const standaloneHostApi: HostApi = {
  extensions: {},
  host: {
    userId: () => null,
    libraryContext: () => null,
    cloudEnabled: () => false,
    saveToCloud: unavailable('Cloud save'),
    myTemplates: {
      list: () => Promise.resolve([]),
      save: unavailable('My Templates'),
      remove: unavailable('My Templates'),
    },
  },
  library: {
    catalog: emptyCatalog(),
    query: () => Promise.resolve({ items: [], nextPage: null }),
    fetch: unavailable('Library'),
  },
  tools: {
    list: () => Promise.resolve([]),
    estimate: () =>
      Promise.resolve({
        limitShare: 0,
        allowed: false,
        reason: 'No tools in this build',
      }),
    run: unavailable('Tools'),
  },
};
