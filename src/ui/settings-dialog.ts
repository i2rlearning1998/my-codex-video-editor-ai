// FINAL2 U1: Settings. General (animations, Q5), Appearance (accent colour)
// and Offline voice & captions. There is no place to enter an API key: voice,
// stock and AI come from the host (owner rule 2026-12-02). Nothing here is a
// project edit or an undo step.
import { t } from '../i18n';
import { setTextSpellcheck, textSpellcheck } from './feature-flags';
import {
  DARK_ACCENTS,
  LIGHT_ACCENTS,
  type AccentPalette,
  type AppearanceMode,
} from '../appearance';
import { diagnosticsButton } from './diagnostics';
import { longTaskFacts, watchLongTasks } from './long-tasks';
import { whisperSelfTest } from '../speech/whisper-worker-client';
import { DEFAULT_MODEL_HOST, modelHost, setModelHost } from '../speech/models';
import { classifyWhisperError, WhisperError } from '../speech/whisper';
import { encodeWav } from '../speech';
import { lastDownloadError } from './local-engines';
import { whisperRunner } from './services';
import { openModal, type ModalHandle } from './components/modal';
import {
  MOTION_SETTINGS,
  applyMotion,
  readMotion,
  systemReducesMotion,
} from './motion';
import { accentChoices, setAccent } from './accent';
import { speechRegistry } from './services';
import { engineTabsVisible } from './developer-mode';
import { localEngines, type LocalEngineView } from './local-engines';

export type SettingsTab = 'general' | 'appearance' | 'offline';
const TABS: SettingsTab[] = engineTabsVisible()
  ? ['general', 'appearance', 'offline']
  : // FIX9: engines and the offline model are the owner's, not theirs.
    ['general', 'appearance'];

const esc = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

function swatches(mode: AppearanceMode, list: readonly AccentPalette[]) {
  return `<div class="accent-group" data-accent-group="${mode}">
    <span class="settings-label" id="accent-${mode}-label">${t(`settings.accent.${mode}`)}</span>
    <div class="accent-swatches" role="radiogroup" aria-labelledby="accent-${mode}-label">
      ${list
        .map(
          (p) =>
            `<button type="button" role="radio" class="accent-swatch" data-accent-mode="${mode}" data-accent-id="${p.id}" aria-label="${esc(t(`settings.accent.name.${p.id}`))}" title="${esc(t(`settings.accent.name.${p.id}`))}" style="--swatch:${p.accent}"></button>`,
        )
        .join('')}
    </div>
  </div>`;
}

function engineRow(view: LocalEngineView): string {
  return `<section class="key-block offline-engine" data-engine="${view.id}">
    <header class="key-block-head"><h4>${esc(t(`settings.offline.${view.id}`))}</h4>
      <span class="key-state" data-state="${view.state}">${esc(view.label)}</span></header>
    <p class="settings-note">${esc(view.note)}</p>
    ${view.progress === undefined ? '' : `<progress class="engine-progress" max="1" value="${view.progress}"></progress>`}
    <div class="key-actions">
      ${view.actions.map((a) => `<button type="button" class="button ${a === 'download' ? 'primary' : 'ghost'} sm" data-engine-action="${a}">${t(`settings.offline.action.${a}`)}</button>`).join('')}
    </div>
  </section>`;
}

let open: ModalHandle | undefined;

/**
 * FIX1 F4: Offline captions › Run self-test. Downloads the model when
 * needed, starts it and runs one second of silence through the real runner,
 * then says which backend ran, how long the start took, and any error in
 * plain words (with Copy diagnostics). Silence giving no words is a pass.
 */
function bindSelfTest(section: HTMLElement) {
  const button = section.querySelector<HTMLButtonElement>(
    '[data-action="whisper-selftest"]',
  )!;
  const result = section.querySelector<HTMLElement>('.selftest-result')!;
  const backend = () =>
    'gpu' in navigator
      ? t('settings.selftest.backendWasmGpu')
      : t('settings.selftest.backendWasm');
  button.onclick = async () => {
    const runner = whisperRunner;
    if (!runner) return;
    button.disabled = true;
    result.dataset.state = 'busy';
    const started = performance.now();
    const steps: string[] = [];
    const stopWatching = watchLongTasks();
    try {
      if (!(await runner.isReady())) {
        result.textContent = t('settings.selftest.downloading');
        await localEngines(speechRegistry()).act('local-whisper', 'download');
        if (!(await runner.isReady()))
          throw (
            lastDownloadError.get('local-whisper') ??
            new WhisperError('not-downloaded', 'check')
          );
      }
      result.textContent = t('settings.selftest.loading');
      const silence = encodeWav({
        sampleRate: 16000,
        channels: [new Float32Array(16000)],
      });
      try {
        await runner.transcribe({
          blob: silence,
          lang: 'en',
          onProgress: (p) => steps.push(`${p.phase} ${p.completed}/${p.total}`),
        });
      } catch (error) {
        if (!(error instanceof WhisperError && error.kind === 'no-speech'))
          throw error;
      }
      stopWatching();
      result.dataset.state = 'ok';
      result.textContent = t('settings.selftest.ok', {
        backend: backend(),
        seconds: (
          (runner.lastLoadMs?.() ?? performance.now() - started) / 1000
        ).toFixed(1),
      });
    } catch (error) {
      const failure = classifyWhisperError(error, 'load');
      const longTasks = stopWatching();
      const worker = await whisperSelfTest();
      result.dataset.state = 'error';
      result.textContent = t('settings.selftest.failed', {
        why: t(`captions.fail.${failure.kind}`),
      });
      result.append(
        ' ',
        diagnosticsButton(() => ({
          feature: 'Offline captions self-test',
          providerId: 'local-whisper',
          step: failure.step,
          error: failure.cause ?? failure,
          timings: { total: performance.now() - started },
          extra: {
            failure: failure.kind,
            backend: backend(),
            steps: steps.join(', '),
            ...longTaskFacts(longTasks),
            ...Object.fromEntries(
              Object.entries(worker).map(([k, v]) => [`worker.${k}`, v]),
            ),
            modelHost: modelHost(),
          },
        })),
      );
    } finally {
      button.disabled = false;
    }
  };
}

/** FIX4 A6: Model source: where the offline model files are downloaded from. */
function bindModelSource(section: HTMLElement) {
  const input = section.querySelector<HTMLInputElement>('#model-source-input')!;
  const status = section.querySelector<HTMLElement>('#model-source-status')!;
  const show = () => {
    input.value = modelHost() === DEFAULT_MODEL_HOST ? '' : modelHost();
  };
  show();
  section.querySelector<HTMLButtonElement>(
    '[data-action="model-source-save"]',
  )!.onclick = () => {
    const ok = setModelHost(input.value);
    status.dataset.state = ok ? 'ok' : 'error';
    status.textContent = t(
      ok ? 'settings.modelSource.saved' : 'settings.modelSource.invalid',
    );
    if (ok) show();
  };
  section.querySelector<HTMLButtonElement>(
    '[data-action="model-source-reset"]',
  )!.onclick = () => {
    setModelHost('');
    show();
    status.dataset.state = 'ok';
    status.textContent = t('settings.modelSource.saved');
  };
}

/** Opens Settings, optionally on one tab (a "fix it" button elsewhere). */
export function openSettings(tab: SettingsTab = 'general'): ModalHandle {
  open?.close();
  let unsubscribe = () => {};
  const handle = openModal({
    titleText: t('settings.title'),
    onClose: () => {
      unsubscribe();
      if (open === handle) open = undefined;
    },
    bodyHtml: `
      <div class="settings-tabs" role="tablist" aria-label="${t('settings.title')}">
        ${TABS.map((id) => `<button type="button" role="tab" id="settings-tab-${id}" data-settings-tab="${id}" aria-controls="settings-pane-${id}">${t(`settings.tab.${id}`)}</button>`).join('')}
      </div>
      <div class="settings-pane" role="tabpanel" id="settings-pane-general" aria-labelledby="settings-tab-general">
        <div class="settings-row">
          <span class="settings-label" id="motion-label">${t('settings.motion')}</span>
          <div class="segmented" role="radiogroup" aria-labelledby="motion-label" id="motion-setting">
            ${MOTION_SETTINGS.map((value) => `<button type="button" role="radio" data-motion-value="${value}">${t(`settings.motion.${value}`)}</button>`).join('')}
          </div>
          <p class="settings-note" id="motion-system">${t('settings.motionSystem', { value: t(systemReducesMotion() ? 'settings.yes' : 'settings.no') })}</p>
        </div>
        <div class="settings-row">
          <button type="button" class="switch-row" id="text-spellcheck-setting" role="switch" aria-checked="${String(textSpellcheck())}"><span>${t('settings.spellcheck')}</span><span class="switch" aria-hidden="true"></span></button>
          <p class="settings-note">${t('settings.spellcheckNote')}</p>
        </div>
      </div>
      <div class="settings-pane" role="tabpanel" id="settings-pane-appearance" aria-labelledby="settings-tab-appearance">
        <div class="settings-row">
          <span class="settings-label">${t('settings.accent')}</span>
          <p class="settings-note">${t('settings.accent.note')}</p>
          ${swatches('dark', DARK_ACCENTS)}
          ${swatches('light', LIGHT_ACCENTS)}
          <div class="accent-preview" aria-hidden="true">
            <span class="accent-preview-button">${t('settings.accent.previewButton')}</span>
            <span class="accent-preview-chip">${t('settings.accent.previewChip')}</span>
          </div>
        </div>
      </div>
      <div class="settings-pane" role="tabpanel" id="settings-pane-offline" aria-labelledby="settings-tab-offline">
        <p class="settings-note settings-lead">${t('settings.offline.lead')}</p>
        <div class="offline-engines"></div>
        <section class="key-block model-source" id="model-source">
          <header class="key-block-head"><h4>${t('settings.modelSource.title')}</h4></header>
          <p class="settings-note">${t('settings.modelSource.note')}</p>
          <input class="key-input" id="model-source-input" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="${DEFAULT_MODEL_HOST}" aria-label="${t('settings.modelSource.title')}" />
          <div class="key-actions">
            <button type="button" class="button secondary sm" data-action="model-source-save">${t('settings.modelSource.save')}</button>
            <button type="button" class="button ghost sm" data-action="model-source-reset">${t('settings.modelSource.reset')}</button>
          </div>
          <p class="selftest-result" id="model-source-status" role="status" aria-live="polite"></p>
        </section>
        <section class="key-block whisper-selftest" id="whisper-selftest">
          <header class="key-block-head"><h4>${t('settings.selftest.title')}</h4></header>
          <p class="settings-note">${t('settings.selftest.note')}</p>
          <div class="key-actions"><button type="button" class="button secondary sm" data-action="whisper-selftest">${t('settings.selftest.run')}</button></div>
          <p class="selftest-result" role="status" aria-live="polite"></p>
        </section>
      </div>
      <div class="modal-actions"><button type="button" class="button primary" id="settings-done">${t('creator.done')}</button></div>`,
  });
  open = handle;
  const root = handle.root;
  root.classList.add('settings-dialog');
  root.closest('.modal-dialog')?.classList.add('settings-dialog');

  const showTab = (id: SettingsTab) => {
    for (const button of root.querySelectorAll<HTMLElement>(
      '[data-settings-tab]',
    )) {
      const on = button.dataset.settingsTab === id;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
    }
    for (const pane of root.querySelectorAll<HTMLElement>('.settings-pane'))
      pane.hidden = pane.id !== `settings-pane-${id}`;
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '[data-settings-tab]',
  ))
    button.onclick = () => showTab(button.dataset.settingsTab as SettingsTab);

  // FINAL3 T2: spell checking in the text editor (off by default).
  const spell = root.querySelector<HTMLButtonElement>(
    '#text-spellcheck-setting',
  )!;
  spell.onclick = () => {
    const next = !textSpellcheck();
    setTextSpellcheck(next);
    spell.setAttribute('aria-checked', String(next));
  };
  // General: animations.
  const syncMotion = () => {
    const current = readMotion();
    for (const button of root.querySelectorAll<HTMLElement>(
      '[data-motion-value]',
    ))
      button.setAttribute(
        'aria-checked',
        String(button.dataset.motionValue === current),
      );
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '[data-motion-value]',
  ))
    button.onclick = () => {
      applyMotion(
        button.dataset.motionValue as (typeof MOTION_SETTINGS)[number],
      );
      syncMotion();
    };
  syncMotion();

  // Appearance: accent swatches, one choice per mode.
  const syncAccent = () => {
    const chosen = accentChoices();
    for (const button of root.querySelectorAll<HTMLElement>('[data-accent-id]'))
      button.setAttribute(
        'aria-checked',
        String(
          chosen[button.dataset.accentMode as AppearanceMode] ===
            button.dataset.accentId,
        ),
      );
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>(
    '[data-accent-id]',
  ))
    button.onclick = () => {
      setAccent(
        button.dataset.accentMode as AppearanceMode,
        button.dataset.accentId!,
      );
      syncAccent();
    };
  syncAccent();

  // Offline engines.
  const engines = root.querySelector<HTMLElement>('.offline-engines')!;
  // A row is rebuilt only when its state or buttons change; progress
  // updates in place, so Cancel stays under the pointer.
  const renderEngines = () => {
    for (const view of localEngines(speechRegistry()).views()) {
      const key = `${view.state}:${view.actions.join(',')}`;
      let row = engines.querySelector<HTMLElement>(
        `[data-engine="${view.id}"]`,
      );
      if (row && row.dataset.key === key) {
        row.querySelector('.key-state')!.textContent = view.label;
        row.querySelector('.settings-note')!.textContent = view.note;
        const bar = row.querySelector<HTMLProgressElement>('.engine-progress');
        if (bar && view.progress !== undefined) bar.value = view.progress;
        continue;
      }
      const holder = document.createElement('div');
      holder.innerHTML = engineRow(view);
      const fresh = holder.firstElementChild as HTMLElement;
      fresh.dataset.key = key;
      for (const button of fresh.querySelectorAll<HTMLButtonElement>(
        '[data-engine-action]',
      ))
        button.onclick = () =>
          void localEngines(speechRegistry()).act(
            view.id,
            button.dataset.engineAction as 'download' | 'cancel' | 'remove',
          );
      if (row) row.replaceWith(fresh);
      else engines.append(fresh);
      row = fresh;
    }
  };
  unsubscribe = localEngines(speechRegistry()).subscribe(renderEngines);
  renderEngines();
  bindSelfTest(root.querySelector<HTMLElement>('#whisper-selftest')!);
  bindModelSource(root.querySelector<HTMLElement>('#model-source')!);

  root.querySelector<HTMLButtonElement>('#settings-done')!.onclick = () =>
    handle.close();
  showTab(tab);
  root
    .querySelector<HTMLElement>(`[data-settings-tab="${tab}"]`)
    ?.focus({ preventScroll: true });
  return handle;
}
