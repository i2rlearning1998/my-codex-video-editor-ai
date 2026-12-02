// Studio M1: fonts that came in a Creator Pack join the font picker, the same
// way fonts the owner published do (text-engine/uploaded installLibraryFont).
import type { CreatorEntry } from '../library/creator-library';
import { fontBytes } from '../creator-pack/font';
import { installLibraryFont } from '../text-engine/uploaded';

export interface CreatorFontSync {
  /** Installs the pack fonts not installed yet. Resolves true when any joined. */
  sync(entries: readonly CreatorEntry[]): Promise<boolean>;
}

export function createCreatorFontSync(
  install: (
    name: string,
    bytes: ArrayBuffer,
  ) => Promise<string | null> = installLibraryFont,
): CreatorFontSync {
  const done = new Set<string>();
  return {
    async sync(entries) {
      let joined = false;
      for (const entry of entries) {
        if (entry.item.type !== 'font') continue;
        const key = `${entry.key}@${entry.packVersion}`;
        if (done.has(key)) continue;
        done.add(key);
        try {
          const bytes = fontBytes(entry.item.data);
          const buffer = bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ) as ArrayBuffer;
          if (await install(entry.name, buffer)) joined = true;
          else done.delete(key);
        } catch {
          done.delete(key);
        }
      }
      return joined;
    },
  };
}
