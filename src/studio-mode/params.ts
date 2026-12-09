// Studio M3: the Studio shell opens the editor on one video: /editor/?video=<id>&view=agent|editor.
// Without `video` the editor behaves exactly as before (the standalone login gate and local saves).
import { readEditorKind, type EditorKind } from './editor-kinds';

export interface StudioParams {
  readonly videoId: string;
  /** Which room the shell asked for: the Agent room (AI layout) or the Editor. */
  readonly view: 'agent' | 'editor';
  /** M8-Canvas: the chat's Canvas shows this video in a frame: the stage, play and Export only. Nothing is saved from it. */
  readonly preview: boolean;
  /** A saved version of the video to show (the Canvas keeps one per AI change); '' = the current one. */
  readonly snapshot: string;
  /** Which kind of editor the shell asked for (M9). Only 'video' is live; see editor-kinds.ts. */
  readonly editor: EditorKind;
}

export function readStudioParams(search: string): StudioParams | null {
  const q = new URLSearchParams(search);
  const id = q.get('video');
  if (!id || !/^[a-f0-9]{8,40}$/i.test(id)) return null;
  const snap = q.get('snap') ?? '';
  return {
    videoId: id,
    view: q.get('view') === 'agent' ? 'agent' : 'editor',
    preview: q.get('view') === 'preview',
    snapshot: /^[a-f0-9]{8,40}$/i.test(snap) ? snap : '',
    editor: readEditorKind(search),
  };
}
