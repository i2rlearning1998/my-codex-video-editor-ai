// Studio M3: what the editor learned from the Core before it started (who is signed in, which video, its saved document).
// Set once by `startStudioMode` (boot), read by main.ts. Null in the standalone editor.
import type { StudioParams } from './params';

export interface StudioVideoMeta {
  readonly id: string;
  readonly project_id: string;
  readonly project_name: string | null;
  readonly title: string;
  readonly category: string;
  readonly type: string;
  readonly aspect: string;
  readonly template_id: string;
  readonly last_view: 'agent' | 'editor';
  readonly has_first_message: boolean;
  readonly rev: number;
}
export interface StudioSession {
  readonly params: StudioParams;
  readonly email: string;
  readonly meta: StudioVideoMeta;
  /** The saved document text, or null for a video that was never opened. */
  readonly doc: string | null;
  /** The saved version the document came from (0: nothing saved yet). */
  readonly rev: number;
  /** The plan's cloud space in bytes (null: unknown). */
  readonly quotaBytes: number | null;
}

let current: StudioSession | null = null;
export const getStudioSession = (): StudioSession | null => current;
export const setStudioSession = (session: StudioSession | null): void => {
  current = session;
};
/** The key the editor's per-person local data uses in Studio (one account = one key). */
export const studioUserKey = (email: string): string =>
  `studio:${email.toLowerCase()}`;
