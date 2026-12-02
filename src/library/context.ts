// Context-aware library: an item may carry `for:<category>` or
// `for:<category>/<type>` tags (set by Admin when it uploads). An item with
// no `for:` tag fits everywhere. With a context ({category, type}) the
// editor lists the matching items first and leaves the rest for "Sab dekho".
import type { LibraryContext } from '../host-api/types';

export const FOR_PREFIX = 'for:';

/** The contexts an entry is meant for (empty = everywhere). */
export function contextsOf(tags: readonly string[]): string[] {
  return tags
    .filter((tag) => tag.startsWith(FOR_PREFIX))
    .map((tag) => tag.slice(FOR_PREFIX.length).toLowerCase());
}

/** 2 = exact type, 1 = category (or everywhere), 0 = does not fit. */
export function contextScore(
  tags: readonly string[],
  context: LibraryContext | undefined,
): 0 | 1 | 2 {
  const wanted = contextsOf(tags);
  if (!context || wanted.length === 0) return 1;
  const category = context.category.toLowerCase();
  const type = context.type?.toLowerCase();
  if (type && wanted.includes(`${category}/${type}`)) return 2;
  if (wanted.includes(category)) return 1;
  return 0;
}

/** Keep what fits, best fit first; `all` switches the filter off. */
export function rankByContext<T extends { tags: readonly string[] }>(
  items: readonly T[],
  context: LibraryContext | undefined,
  all = false,
): T[] {
  if (all || !context) return [...items];
  return items
    .map((item, index) => ({
      item,
      index,
      score: contextScore(item.tags, context),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.item);
}
