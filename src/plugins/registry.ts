// The plugin registry: the one list the editor, the library context and the
// Admin screens read. Registering is the only step to add a category.
import type { CategoryPlugin, FeaturePlugin, Plugin } from './types';

const ID = /^[a-z][a-z0-9-]{1,30}$/;
const plugins = new Map<string, Plugin>();
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of [...listeners]) listener();
};

export class PluginError extends Error {}

/** Adds a plugin. Returns a function that removes it again (tests, reload). */
export function registerPlugin(plugin: Plugin): () => void {
  if (!ID.test(plugin.id))
    throw new PluginError(`Bad plugin id "${plugin.id}"`);
  if (plugins.has(plugin.id))
    throw new PluginError(`Plugin "${plugin.id}" is already registered`);
  for (const group of [plugin.switches, plugin.limits, plugin.rules]) {
    const ids = group.map((item) => item.id);
    if (new Set(ids).size !== ids.length)
      throw new PluginError(`Plugin "${plugin.id}" repeats an id`);
  }
  plugins.set(plugin.id, plugin);
  emit();
  return () => {
    if (plugins.get(plugin.id) === plugin) {
      plugins.delete(plugin.id);
      emit();
    }
  };
}
export const registerCategory = (plugin: CategoryPlugin): (() => void) =>
  registerPlugin(plugin);
export const registerFeature = (plugin: FeaturePlugin): (() => void) =>
  registerPlugin(plugin);

export const allPlugins = (): Plugin[] => [...plugins.values()];
export const categories = (): CategoryPlugin[] =>
  allPlugins().filter((p): p is CategoryPlugin => p.kind === 'category');
export const features = (): FeaturePlugin[] =>
  allPlugins().filter((p): p is FeaturePlugin => p.kind === 'feature');
export const categoryById = (id: string): CategoryPlugin | undefined =>
  categories().find((p) => p.id === id);
export function onPluginsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
