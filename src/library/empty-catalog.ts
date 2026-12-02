// The catalog an editor has when nothing is plugged in: only the tiny
// built-in pack (never empty, so the editor always works). A host replaces
// it with the real published library (`setHostApi`).
import type { CatalogView } from '../host-api/types';
import { FALLBACK_ITEMS } from './fallback';

export function emptyCatalog(): CatalogView {
  return {
    ready: Promise.resolve(),
    status: { source: 'fallback', catalogVersion: null, problem: null },
    onChange: () => () => undefined,
    refresh: () => Promise.resolve('offline'),
    config: () => null,
    entries: () => [],
    entry: () => undefined,
    manifest: () => ({
      version: 1,
      pack: { id: 'fallback', name: { en: 'Basics', hi: 'बुनियादी' } },
      templates: [],
      items: [...FALLBACK_ITEMS],
    }),
    payloads: () => [],
    url: (path) => path,
    file: () => Promise.resolve(null),
    has: () => Promise.resolve(false),
    poster: () => null,
    prefetch: () => Promise.resolve(),
    isBaselineFile: () => false,
  };
}
