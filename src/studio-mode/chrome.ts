// Studio M3: the small pieces the Studio shell adds to the editor's top bar: a way back to the project, and the
// layout switch named for what it is in Studio ("Agent room" | "Editor"). Text only; no markup from data.
import { t } from '../i18n';
import type { StudioVideoMeta } from './session';

export function mountStudioChrome(o: {
  root: HTMLElement;
  meta: StudioVideoMeta;
  view: 'agent' | 'editor';
  openAgent: () => void;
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
  const ai = o.root.querySelector<HTMLElement>('#mode-ai');
  if (ai) {
    ai.textContent = t('studio.agentRoom');
    ai.title = t('studio.agentRoomTitle');
  }
}
