export * from './types';
export * from './registry';
export { VIDEO_CATEGORY } from './video';
export { adminSections } from './admin-manifest';
import { hostApi } from '../host-api';
import { registerCategory, categoryById } from './registry';
import type { CategoryPlugin } from './types';
import { VIDEO_CATEGORY } from './video';

/** The editor's built-in plugins (Video). Safe to call more than once. */
export function registerBuiltinPlugins(): void {
  if (!categoryById(VIDEO_CATEGORY.id)) registerCategory(VIDEO_CATEGORY);
}

/**
 * The category plugin of the open document: the host's library context names
 * it (Studio), else Video. A name nobody registered falls back to Video.
 */
export function activeCategory(): CategoryPlugin {
  registerBuiltinPlugins();
  const wanted = hostApi().host.libraryContext()?.category;
  return (wanted && categoryById(wanted)) || VIDEO_CATEGORY;
}
