// M14: the Version history dialog. "Save a version now" with an optional
// name, then a list newest first with Restore, Rename and Delete.
import { getLanguage, t } from '../i18n';
import type { VersionSummary } from '../persistence/version-history';
import {
  confirmDialog,
  escapeHtml,
  openModal,
  promptDialog,
} from './components/modal';

export interface VersionsApi {
  list(): Promise<VersionSummary[]>;
  save(label: string): Promise<void>;
  restore(id: string): Promise<void>;
  rename(id: string, name: string): Promise<boolean>;
  remove(id: string): Promise<void>;
}

export function openVersionsDialog(api: VersionsApi): void {
  const handle = openModal({
    titleText: escapeHtml(t('versions.title')),
    bodyHtml: `<p class="versions-note">${escapeHtml(t('versions.note'))}</p><div class="versions-bar"><button type="button" class="button primary" data-role="version-save">${escapeHtml(t('versions.saveNow'))}</button></div><div class="versions-list" data-role="versions-list"></div>`,
  });
  handle.root.classList.add('versions-dialog');
  const host = handle.root.querySelector<HTMLElement>('.versions-list')!;
  const render = async () => {
    const items = await api.list();
    host.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'projects-empty';
      empty.textContent = t('versions.empty');
      host.append(empty);
      return;
    }
    for (const item of items) {
      const row = document.createElement('div');
      row.className = 'project-row version-row';
      row.dataset.versionId = item.id;
      row.dataset.kind = item.kind;
      const when = new Date(item.updated).toLocaleString(getLanguage());
      const title = item.name || t(`versions.kind.${item.kind}`);
      row.innerHTML = `<span class="project-info"><strong class="project-row-name">${escapeHtml(title)}</strong><span class="project-row-time">${escapeHtml(when)}${item.name ? ` · ${escapeHtml(t(`versions.kind.${item.kind}`))}` : ''}</span></span>`;
      const actions = document.createElement('span');
      actions.className = 'project-actions';
      const button = (
        role: string,
        label: string,
        run: () => Promise<void>,
      ) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'button';
        element.dataset.role = role;
        element.textContent = label;
        element.onclick = () => void run().then(render, render);
        actions.append(element);
        return element;
      };
      button('restore', t('versions.restore'), async () => {
        if (
          await confirmDialog(t('versions.restoreConfirm'), {
            titleText: t('versions.restore'),
            confirmLabel: t('versions.restore'),
            cancelLabel: t('action.cancel'),
          })
        ) {
          await api.restore(item.id);
          handle.close();
        }
      });
      button('rename', t('versions.rename'), async () => {
        const name = await promptDialog(t('versions.rename'), item.name, {
          label: t('versions.nameLabel'),
          confirmLabel: t('versions.rename'),
          cancelLabel: t('action.cancel'),
          maxLength: 120,
        });
        if (name) await api.rename(item.id, name);
      });
      button('delete', t('projects.delete'), () =>
        api.remove(item.id),
      ).classList.add('danger');
      row.append(actions);
      host.append(row);
    }
  };
  handle.root.querySelector<HTMLButtonElement>(
    '[data-role="version-save"]',
  )!.onclick = () => void api.save('').then(render, render);
  void render();
}
