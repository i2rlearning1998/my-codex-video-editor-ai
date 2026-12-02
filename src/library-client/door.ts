// The standalone editor's library door: the signed catalog + baseline pack
// (this folder's client). Studio replaces it with the Core library.
import type {
  LibraryEntry,
  LibraryPage,
  LibraryQuery,
  LibrarySource,
} from '../host-api/types';
import { rankByContext } from '../library/context';
import { categoryOf } from '../library/format';
import type { CatalogEntry } from '../library/format';
import { libraryClient } from './index';
import type { LibraryClient } from './client';

const PAGE = 40;

function toEntry(
  entry: CatalogEntry,
  base: (p: string) => string,
): LibraryEntry {
  return {
    id: entry.id,
    kind: entry.kind,
    title: entry.name.en,
    thumbUrl: entry.thumbUrl ? base(entry.thumbUrl) : '',
    tags: entry.tags,
    ...(entry.license.credit ? { attribution: entry.license.credit } : {}),
  };
}

export function catalogLibrarySource(
  client: LibraryClient = libraryClient(),
): LibrarySource {
  return {
    catalog: client,
    async query(q: LibraryQuery): Promise<LibraryPage> {
      await client.ready;
      const text = q.text?.trim().toLowerCase();
      const pool = client
        .entries(categoryOf(q.kind as CatalogEntry['kind']))
        .filter((entry) => entry.kind === q.kind)
        .filter(
          (entry) =>
            !text ||
            entry.name.en.toLowerCase().includes(text) ||
            entry.name.hi.includes(text) ||
            entry.tags.some((tag) => tag.toLowerCase().includes(text)),
        );
      const ranked = rankByContext(pool, q.context, q.all);
      const from = (q.page ?? 0) * PAGE;
      return {
        items: ranked
          .slice(from, from + PAGE)
          .map((entry) => toEntry(entry, (p) => client.url(p))),
        nextPage: from + PAGE < ranked.length ? (q.page ?? 0) + 1 : null,
      };
    },
    async fetch(entryId, signal) {
      const entry = client.entry(entryId);
      if (!entry) throw new Error('Library entry not found');
      const ref =
        entry.media?.full ??
        ('file' in entry.payload ? entry.payload.file : null);
      if (!ref)
        return new Blob([JSON.stringify(entry.payload)], {
          type: 'application/json',
        });
      signal?.throwIfAborted();
      const blob = await client.file(ref);
      if (!blob) throw new Error('Library file is not available');
      return blob;
    },
  };
}
