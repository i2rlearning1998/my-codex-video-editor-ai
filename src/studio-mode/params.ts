// Studio M3: the Studio shell opens the editor on one video: /editor/?video=<id>&view=agent|editor.
// Without `video` the editor behaves exactly as before (the standalone login gate and local saves).
export interface StudioParams {
  readonly videoId: string;
  /** Which room the shell asked for: the Agent room (AI layout) or the Editor. */
  readonly view: 'agent' | 'editor';
}

export function readStudioParams(search: string): StudioParams | null {
  const q = new URLSearchParams(search);
  const id = q.get('video');
  if (!id || !/^[a-f0-9]{8,40}$/i.test(id)) return null;
  return { videoId: id, view: q.get('view') === 'agent' ? 'agent' : 'editor' };
}
