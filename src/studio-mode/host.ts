// Studio M3: the editor's host door for a video opened from the Studio shell. The left-panel libraries follow what
// the video is (its category and type, set by Admin); "Show all" still reaches the whole library.
import type { HostApi } from '../host-api/types';
import type { StudioVideoMeta } from './session';

export function studioHostApi(base: HostApi, meta: StudioVideoMeta): HostApi {
  return {
    ...base,
    host: {
      ...base.host,
      libraryContext: () => ({
        category: meta.category,
        ...(meta.type ? { type: meta.type } : {}),
      }),
    },
  };
}
