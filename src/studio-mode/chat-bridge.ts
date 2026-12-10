// Phase 1 / M11: chat editing inside Studio.
// The Agent room (a chat page in a frame of our own origin) and the editor talk through postMessage:
//   editor -> chat: {sf:'selection', items:[{id,name}]}     what is selected right now (the chip)
//                   {sf:'edit-result', req, ok, id?, summary?, count?, message?}   a proposal, or a plain failure
//                   {sf:'edit-done', id, ok, message?}       the proposal was applied / discarded
//   chat -> editor: {sf:'hello'}                              the chat opened: send the selection
//                   {sf:'edit', req, text}                    change the selected layers like this
//                   {sf:'edit-apply', id} / {sf:'edit-discard', id}
// The edit itself is the editor's own chat engine (src/editor-chat): the model only proposes ordinary commands, the editor
// checks every one with its own validators and applies them as ONE undo step. The model question goes to the Core
// (/v1/studio/editor/ask: same models, same limits as the chat). Nothing here shows the editor file.
import type { EditorChatEngine, SelectionRef } from '../contracts/p3';
/** One charged model call (the shape the editor chat engine expects). */
export type ModelAsk = (req: {
  readonly system: string;
  readonly user: string;
  readonly maxOutputTokens: number;
  readonly signal?: AbortSignal;
}) => Promise<{ readonly text: string; readonly credits: number }>;
import { core } from './core-cloud';

export const STUDIO_EDIT_PROMPT =
  'You change a video project for a person who asked in plain words. Answer with ONE JSON object {"summary": string, "commands": [...]} and nothing else. "summary" is one short plain sentence about what changes. Use only these command types: {{commands}}. Every command needs "compositionId" (the scene named in the selection). Change only what was asked, and only the selected items. {{context}}';

/** The model question, answered by the Core (limits and charges are the Core's). */
export const coreAsk: ModelAsk = async ({ system, user, maxOutputTokens }) => {
  const r = await core('POST', '/v1/studio/editor/ask', {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ system, user, max_tokens: maxOutputTokens }),
  });
  const j = (await r.json()) as { text: string; credits?: number };
  return { text: j.text ?? '', credits: j.credits ?? 0 };
};

interface BridgeDeps {
  readonly chat: () => Promise<EditorChatEngine | null>;
  readonly selection: () => readonly { id: string; name: string }[];
  readonly sceneId: () => string;
  /** M14: the time range the person marked on the timeline (in and out), if any. */
  readonly range?: () => { from: number; to: number } | null;
  /** The open scene (its name is shown on the chip). */
  readonly scene: () => { id: string; name: string };
  readonly onSelection: (listener: () => void) => () => void;
  readonly room: () => { frameWindow: Window | null } | null;
  /** Words the person sees (already translated). */
  readonly words: {
    readonly noChat: string;
    readonly noSelection: string;
    readonly failed: string;
  };
}

/** Starts listening. Returns a stop function. */
export function mountChatBridge(d: BridgeDeps): () => void {
  const post = (msg: Record<string, unknown>) =>
    d.room()?.frameWindow?.postMessage({ ...msg, sf: msg.sf }, location.origin);
  let last = '';
  const sendSelection = (force = false) => {
    const items = d.selection().map((s) => ({ id: s.id, name: s.name }));
    const scene = d.scene();
    const range = d.range?.() ?? null;
    const key = JSON.stringify([items, scene, range]);
    if (!force && key === last) return;
    last = key;
    post({ sf: 'selection', items, scene, range });
  };
  const stopSel = d.onSelection(() => sendSelection());
  const refs = (target: string): SelectionRef[] => {
    const range = d.range?.();
    if (target === 'range')
      return range
        ? [
            {
              kind: 'range' as const,
              id: d.sceneId(),
              sceneId: d.sceneId(),
              from: range.from,
              to: range.to,
            },
          ]
        : [];
    return target === 'scene'
      ? [{ kind: 'scene' as const, id: d.sceneId() }]
      : d.selection().map((s) => ({
          kind: 'layer' as const,
          id: s.id,
          sceneId: d.sceneId(),
        }));
  };
  const running = new Map<string, AbortController>();
  const listener = async (e: MessageEvent) => {
    const frame = d.room()?.frameWindow;
    if (!frame || e.source !== frame || e.origin !== location.origin) return;
    const m = e.data as {
      sf?: string;
      req?: string;
      id?: string;
      text?: string;
      target?: string;
    } | null;
    if (!m || typeof m.sf !== 'string') return;
    if (m.sf === 'hello') {
      sendSelection(true);
      return;
    }
    const chat = await d.chat();
    if (m.sf === 'edit' && typeof m.req === 'string') {
      const req = m.req;
      if (!chat) {
        post({ sf: 'edit-result', req, ok: false, message: d.words.noChat });
        return;
      }
      const sel = refs(
        m.target === 'scene' || m.target === 'range' ? m.target : 'layers',
      );
      if (!sel.length) {
        post({
          sf: 'edit-result',
          req,
          ok: false,
          message: d.words.noSelection,
        });
        return;
      }
      const ctl = new AbortController();
      running.set(req, ctl);
      try {
        for await (const ev of chat.send({
          text: String(m.text ?? ''),
          selection: sel,
          attachmentIds: [],
          signal: ctl.signal,
        })) {
          if (ev.type === 'proposal') {
            post({
              sf: 'edit-result',
              req,
              ok: true,
              id: ev.id,
              summary: ev.summary.en,
              count: ev.commandCount,
              credits: ev.credits,
            });
            return;
          }
          if (ev.type === 'failure') {
            post({
              sf: 'edit-result',
              req,
              ok: false,
              message: ev.failure.message.en,
            });
            return;
          }
        }
        post({ sf: 'edit-result', req, ok: false, message: d.words.failed });
      } catch {
        post({ sf: 'edit-result', req, ok: false, message: d.words.failed });
      } finally {
        running.delete(req);
      }
      return;
    }
    if (m.sf === 'edit-cancel' && typeof m.req === 'string') {
      running.get(m.req)?.abort();
      return;
    }
    if (m.sf === 'edit-apply' && typeof m.id === 'string') {
      const r = chat ? await chat.apply(m.id) : null;
      post({
        sf: 'edit-done',
        id: m.id,
        ok: !!r?.ok,
        applied: true,
        message: r && !r.ok ? r.failure.message.en : undefined,
      });
      return;
    }
    if (m.sf === 'edit-discard' && typeof m.id === 'string') {
      chat?.discard(m.id);
      post({ sf: 'edit-done', id: m.id, ok: true, applied: false });
    }
  };
  window.addEventListener('message', listener);
  return () => {
    window.removeEventListener('message', listener);
    stopSel();
  };
}
