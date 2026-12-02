// Block kits: sets of blocks a host plugs into the editor (the first one is
// "Style kit 1", the Earth and Eratosthenes teaching graphics). The editor
// ships only the starter blocks; a kit registers itself, so Studio can load
// kits from its content store and the standalone build registers the Earth
// kit at start. Registering again with the same id replaces the old kit.
import type { BlockModule } from './types';

const kits = new Map<string, readonly BlockModule[]>();
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of [...listeners]) listener();
};

/** Adds a kit. Returns a function that removes it again. */
export function registerBlockKit(
  id: string,
  mods: readonly BlockModule[],
): () => void {
  const copy = Object.freeze([...mods]);
  kits.set(id, copy);
  emit();
  return () => {
    if (kits.get(id) === copy) {
      kits.delete(id);
      emit();
    }
  };
}
/** Every block of every registered kit, in registration order. */
export const kitBlocks = (): BlockModule[] => [...kits.values()].flat();
export const kitIds = (): string[] => [...kits.keys()];
export function onKitsChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
