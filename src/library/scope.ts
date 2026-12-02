// Context scope of the library panels: the template being edited (its
// category and type) decides which library items show first. "Sab dekho"
// (show all) switches the filter off. The host supplies the context; with
// none (a plain editor) nothing is filtered.
import { hostApi } from '../host-api';
import type { LibraryContext } from '../host-api/types';
import { rankByContext } from './context';

let showAll = false;
const listeners = new Set<() => void>();

export function libraryContext(): LibraryContext | undefined {
  return hostApi().host.libraryContext() ?? undefined;
}
/** Whether the "Show all" switch applies (a type is known). */
export const scopeHasSwitch = (): boolean => !!libraryContext()?.type;
export const scopeShowsAll = (): boolean => showAll;
export function setShowAll(value: boolean): void {
  if (showAll === value) return;
  showAll = value;
  for (const listener of [...listeners]) listener();
}
export function onScopeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
/** Items that fit the open template, best fit first (all when switched off). */
export function scoped<T extends { tags: readonly string[] }>(
  items: readonly T[],
): T[] {
  return rankByContext(items, libraryContext(), showAll);
}
