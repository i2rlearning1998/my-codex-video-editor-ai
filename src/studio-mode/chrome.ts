// Studio M3: the small pieces the Studio shell adds to the editor's top bar: a way back to the project, and the
// layout switch named for what it is in Studio ("Agent room" | "Editor"). Text only; no markup from data.
import { t } from '../i18n';
import type { StudioVideoMeta } from './session';

export function mountStudioChrome(o: {
  root: HTMLElement;
  meta: StudioVideoMeta;
  view: 'agent' | 'editor';
  openAgent: () => void;
  /** M8-Canvas: freeze this version of the video and add it to the chat's Canvas. Resolves true when it was added. */
  addToChat: () => Promise<boolean>;
  message: (text: string) => void;
}): void {
  const start = o.root.querySelector('.topbar-start');
  if (start && !start.querySelector('[data-studio-back]')) {
    const back = document.createElement('a');
    back.href = `/#/project/${encodeURIComponent(o.meta.project_id)}`;
    back.dataset.studioBack = '';
    back.className = 'studio-back';
    back.title = t('studio.backToProject');
    const label = document.createElement('span');
    label.textContent = o.meta.project_name ?? t('studio.project');
    back.append('‹ ', label);
    // Leaving goes through the editor's own "keep it in the cloud?" step (the Back button does the same).
    back.addEventListener('click', (event) => {
      event.preventDefault();
      history.back();
    });
    start.prepend(back);
  }
  const end = o.root.querySelector('.topbar-end');
  if (end && !end.querySelector('[data-studio-canvas]')) {
    const add = document.createElement('button');
    add.type = 'button';
    add.id = 'studio-canvas-add';
    add.dataset.studioCanvas = '';
    add.className = 'studio-canvas-add';
    add.title = `${t('studio.canvasAdd')} - ${t('studio.canvasAddTitle')}`;
    add.setAttribute('aria-label', t('studio.canvasAdd'));
    add.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
    add.addEventListener('click', () => {
      add.disabled = true;
      void o
        .addToChat()
        .then((ok) =>
          o.message(ok ? t('studio.canvasAdded') : t('studio.canvasFailed')),
        )
        .finally(() => {
          add.disabled = false;
        });
    });
    end.prepend(add);
  }
  const ai = o.root.querySelector<HTMLElement>('#mode-ai');
  if (ai) {
    ai.textContent = t('studio.agentRoom');
    ai.title = t('studio.agentRoomTitle');
  }
}
