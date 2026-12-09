// Phase 2 / M9: the editor shell knows every kind of editor the Studio can open (/editor/?video=<id>&editor=<kind>).
// Only the video editor exists today. Any other kind shows a plain "coming soon" page instead of loading the video editor on the wrong thing.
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

/** A small page that says this editor is not ready, with a way back to the Studio. */
export function showComingSoon(
  kind: EditorKind,
  doc: Document = document,
): void {
  const info = EDITOR_KINDS[kind];
  const box = doc.createElement('main');
  box.setAttribute('role', 'status');
  box.style.cssText =
    'font:16px system-ui,sans-serif;max-width:420px;margin:12vh auto;padding:0 20px;text-align:center';
  const h = doc.createElement('h1');
  h.textContent = `${info.label} is coming soon`;
  h.style.cssText = 'font-size:22px;margin:0 0 10px';
  const p = doc.createElement('p');
  p.textContent =
    'This kind of design is not ready yet. Your other designs are safe. You can make a video now.';
  const a = doc.createElement('a');
  a.href = '/';
  a.textContent = 'Back to Studio';
  a.style.cssText =
    'display:inline-block;margin-top:14px;padding:10px 18px;border-radius:12px;background:#6b46ff;color:#fff;text-decoration:none;font-weight:650';
  box.append(h, p, a);
  doc.body.replaceChildren(box);
}
