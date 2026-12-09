// Studio Agent room v1: the editor stays exactly as it is, only narrower. Clicking "Agent room" slides the editor to
// the right and a narrow chat panel opens on the left; clicking "Editor" slides the chat away again.
// The chat is the Studio's own chat page for this video (one chat per video, shared with the AI Agent page), shown in a
// frame of our own origin. The frame loads the first time the room opens, so the editor's first load carries nothing.
import { t } from '../i18n';

export interface StudioRoom {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
  /** The chat frame's window (null until the room was opened once): the editor talks to the chat through it. */
  readonly frameWindow: Window | null;
}

let current: StudioRoom | null = null;
/** The room of this editor tab, or null when the editor runs on its own (not in Studio). */
export const studioRoom = (): StudioRoom | null => current;

export function mountStudioRoom(o: {
  app: HTMLElement;
  shell: HTMLElement;
  videoId: string;
  onClose: () => void;
}): StudioRoom {
  const panel = document.createElement('aside');
  panel.id = 'studio-room';
  panel.className = 'studio-room';
  panel.setAttribute('aria-label', t('studio.roomLabel'));
  panel.setAttribute('aria-hidden', 'true');
  panel.inert = true;
  // Phone only (CSS shows it): the chat covers the editor, so the way back is inside the panel.
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'studio-room-back';
  back.textContent = `‹ ${t('studio.roomBack')}`;
  back.addEventListener('click', () => o.onClose());
  panel.append(back);
  let frame: HTMLIFrameElement | null = null;
  let opened = false;
  let watch: ResizeObserver | null = null;
  let pending = 0;
  // The editor lays itself out by its own width (workspace.ts); tell it each time the width changes while it slides.
  const relayout = () => {
    if (pending) return;
    pending = requestAnimationFrame(() => {
      pending = 0;
      window.dispatchEvent(new Event('resize'));
    });
  };
  const room: StudioRoom = {
    get isOpen() {
      return opened;
    },
    get frameWindow() {
      return frame?.contentWindow ?? null;
    },
    open() {
      if (opened) return;
      opened = true;
      if (!frame) {
        frame = document.createElement('iframe');
        frame.className = 'studio-room-frame';
        frame.title = t('studio.roomLabel');
        frame.src = `/#/room/${encodeURIComponent(o.videoId)}`;
        frame.setAttribute('allow', 'clipboard-write; microphone');
        panel.append(frame);
      }
      panel.inert = false;
      panel.setAttribute('aria-hidden', 'false');
      watch ??= new ResizeObserver(relayout);
      watch.observe(o.shell);
      o.shell.classList.add('room-open');
      document.documentElement.classList.add('room-on');
      panel.classList.add('on');
    },
    close() {
      if (!opened) return;
      opened = false;
      panel.classList.remove('on');
      panel.inert = true;
      panel.setAttribute('aria-hidden', 'true');
      o.shell.classList.remove('room-open');
      document.documentElement.classList.remove('room-on');
      // Keep watching until the slide ends, then stop.
      window.setTimeout(() => {
        if (!opened) watch?.disconnect();
        relayout();
      }, 320);
    },
  };
  o.app.append(panel);
  // The Editor | Agent room switch stays visible on narrow screens too (the plain editor hides it below 1024 px).
  document.documentElement.classList.add('studio-room-ready');
  current = room;
  return room;
}
