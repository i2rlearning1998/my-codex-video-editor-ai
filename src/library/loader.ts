// H5: the library the panels read. Phase 1 (P1-22): it comes from the
// signed catalog through the library client (cached in this browser, the
// tiny fallback pack when there is neither a cache nor a catalog), in the
// same `LibraryManifest` shape as before, so the panels hardly change.
// A failure is reported, never thrown at start-up.
import type { LibraryManifest } from './schema';
import { hostApi } from '../host-api';
import { onScopeChange, scoped } from './scope';

export function loadLibrary(): Promise<LibraryManifest> {
  const client = hostApi().library.catalog;
  return client.ready.then(() => {
    const manifest = client.manifest();
    // The open template's context: matching items first, "Show all" lifts it.
    return { ...manifest, items: scoped(manifest.items) };
  });
}

/** Called after the catalog changed (a refresh found a new version). */
export function onLibraryChange(listener: () => void): () => void {
  const stopCatalog = hostApi().library.catalog.onChange(listener);
  const stopScope = onScopeChange(listener);
  return () => {
    stopCatalog();
    stopScope();
  };
}
