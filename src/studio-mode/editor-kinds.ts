// Phase 2 / M9: the editor shell knows every kind of editor the Studio can open (/editor/?video=<id>&editor=<kind>).
// Only the video editor exists today. start.ts shows a plain "coming soon" page for any other kind instead of loading the video editor on the wrong thing.
export type EditorKind =
  'video' | 'deck' | 'doc' | 'board' | 'sheet' | 'site' | 'image';

export interface EditorKindInfo {
  readonly label: string;
  readonly live: boolean;
}

export const EDITOR_KINDS: Readonly<Record<EditorKind, EditorKindInfo>> = {
  video: { label: 'Video editor', live: true },
  deck: { label: 'Presentation editor', live: false },
  doc: { label: 'Doc editor', live: false },
  board: { label: 'Whiteboard', live: false },
  sheet: { label: 'Sheet editor', live: false },
  site: { label: 'Website editor', live: false },
  image: { label: 'Image editor', live: false },
};

/** The kind named in the address; no or an unknown name means the video editor (every older link keeps working). */
export function readEditorKind(search: string): EditorKind {
  const v = new URLSearchParams(search).get('editor') ?? 'video';
  return Object.prototype.hasOwnProperty.call(EDITOR_KINDS, v)
    ? (v as EditorKind)
    : 'video';
}
