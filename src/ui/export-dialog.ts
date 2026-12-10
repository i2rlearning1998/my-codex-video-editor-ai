import { wordmarkHtml } from '../brand/brand';
// W5-A Export dialog (EXP-001, EXP-002, EXP-006, EXP-008, EXP-009, APP-015).
// H3 (Canva): Quality (720p, 1080p, 4K: the output's shorter edge, in the
// canvas's shape) and the file name; More options holds the format, frame
// rate and range. Platform sizes are canvas sizes, not export presets.
import type { Asset, Composition, DeepReadonly } from '../core';
import { createNumberField, syncNumberField } from './components/number-field';
import {
  download,
  missingMedia,
  probeMp4,
  startExport,
  type ExportRun,
} from '../export/client';
import {
  FRAME_RATES,
  RESOLUTIONS,
  defaultResolution,
  defaultSettings,
  remainingSeconds,
  resolutionSize,
  type ExportSettings,
  gifSettings,
  audioSettings,
  type ExportKind,
} from '../export/settings';
import type { AudioDecoder, MediaStore } from '../media';
import { formatDuration, formatNumber, t } from '../i18n';
import { openModal } from './components/modal';
import { joinScenes } from '../export/join';
import { sceneCuts } from '../core';

export interface ExportDialogOptions {
  composition: DeepReadonly<Composition>;
  /** G5: every scene in playback order; with more than one, All is offered. */
  scenes?: readonly DeepReadonly<Composition>[];
  assets: readonly DeepReadonly<Asset>[];
  background: string;
  projectName: string;
  /** FINAL2 U5: project settings.masterVolume (linear 0 to 2). */
  masterVolume?: number;
  store: Promise<MediaStore | null>;
  decoder: AudioDecoder;
  /** The playhead frame as a PNG, drawn like the export (EXP-009). */
  renderFrame(): Promise<Blob>;
  /** I2: keeps the frame in Project Media as a Design. */
  saveFrame?(blob: Blob, name: string): Promise<void>;
  toast(text: string, kind: 'info' | 'success' | 'error'): void;
  /** X1: bakes code animations at Full quality first. */
  prepareCode?(
    composition: DeepReadonly<Composition>,
    progress: (done: number, total: number) => void,
    cancelled: () => boolean,
  ): Promise<void>;
  /** P2-R2: null when the plan allows one more video export, else why not. */
  allowExport?(): Promise<string | null>;
  /** P2-R2: a finished video export (its container). */
  exported?(kind: string): Promise<void>;
}

const field = (id: string, label: string, control: string) =>
  `<label class="export-field" for="${id}"><span>${label}</span>${control}</label>`;

export function openExportDialog(options: ExportDialogOptions) {
  // G5: all scenes joined end to end (the default), or this scene only.
  const scenes = options.scenes ?? [options.composition];
  let joined: DeepReadonly<Composition> | null = null;
  let joinError = '';
  try {
    joined = scenes.length > 1 ? joinScenes(scenes) : null;
  } catch (error) {
    joinError = error instanceof Error ? error.message : String(error);
  }
  let composition = joined ?? options.composition;
  let settings: ExportSettings = {
    ...defaultSettings(composition, options.projectName),
    ...resolutionSize(composition, defaultResolution(composition)),
  };
  let run: ExportRun | null = null;
  const modal = openModal({
    titleText: t('export.title'),
    persistent: true,
    onClose: () => run?.cancel(),
    bodyBuilder: (body) => {
      body.innerHTML = `
        <div class="export-brand">${wordmarkHtml('sm')}</div>
        <form class="export-form" id="export-form">
          ${
            scenes.length > 1
              ? field(
                  'export-scenes',
                  t('export.scenes'),
                  `<select id="export-scenes"><option value="all"${joined ? '' : ' disabled'}>${t('export.scenes.all', { count: formatNumber(scenes.length) })}</option><option value="current">${t('export.scenes.current')}</option></select>`,
                )
              : ''
          }
          <p class="export-format" id="export-scenes-note" role="note"${joinError ? '' : ' hidden'}>${joinError}</p>
          ${field(
            'export-kind',
            t('export.kind'),
            `<select id="export-kind"><option value="video">${t('export.kind.video')}</option><option value="gif">${t('export.kind.gif')}</option><option value="audio">${t('export.kind.audio')}</option></select>`,
          )}
          ${field(
            'export-resolution',
            t('export.quality'),
            `<select id="export-resolution">${RESOLUTIONS.map(
              (edge) =>
                `<option value="${edge}">${t(`export.resolution.${edge}`)}</option>`,
            ).join('')}</select>`,
          )}
          <p class="export-size" id="export-size" role="status"></p>
          ${field('export-name', t('export.fileName'), `<input id="export-name" type="text" maxlength="120" />`)}
          <details class="export-more" id="export-more">
            <summary>${t('export.more')}</summary>
            <div class="export-row">
              ${field(
                'export-container',
                t('export.formatChoice'),
                `<select id="export-container"><option value="auto">${t('export.container.auto')}</option><option value="webm">${t('export.container.webm')}</option></select>`,
              )}
              ${field(
                'export-fps',
                t('export.fps'),
                `<select id="export-fps">${[
                  ...new Set([composition.fps, ...FRAME_RATES]),
                ]
                  .sort((a, b) => a - b)
                  .map(
                    (fps) =>
                      `<option value="${fps}">${formatNumber(fps)}</option>`,
                  )
                  .join('')}</select>`,
              )}
            </div>
            <div class="export-row">
              <div class="export-field" id="export-start-slot"></div>
              <div class="export-field" id="export-end-slot"></div>
            </div>
            <div class="export-row">
              <div class="export-field" id="export-start-frame-slot"></div>
              <div class="export-field" id="export-end-frame-slot"></div>
            </div>
            <p class="export-range-note" id="export-range-note" role="alert" hidden></p>
          </details>
          <p class="export-format" id="export-format" role="status"></p>
          <div class="export-missing" id="export-missing" role="alert" hidden></div>
          <div class="export-progress" id="export-progress" hidden>
            <progress id="export-bar" max="100" value="0"></progress>
            <span id="export-status" role="status"></span>
          </div>
          <div class="export-actions">
            <button type="button" class="button" id="export-png">${t('export.png')}</button>
            <button type="button" class="button" id="export-png-media"${options.saveFrame ? '' : ' hidden'}>${t('export.saveToMedia')}</button>
            <button type="button" class="button" id="export-cancel" hidden>${t('media.cancel')}</button>
            <button type="submit" class="button primary" id="export-start-button">${t('export.start.button')}</button>
          </div>
        </form>`;
    },
  });
  const root = modal.root;
  const find = <T extends HTMLElement>(id: string) =>
    root.querySelector<T>(`#${id}`)!;
  // J3: the range uses the shared NumberField (steppers, wheel, arrow keys).
  // V7 (spec 11.2): seconds and frames, linked through the scene's frame
  // rate (frame = round(seconds × fps)); editing one updates the other.
  for (const [id, key] of [
    ['export-start', 'export.start'],
    ['export-end', 'export.end'],
  ] as const)
    find(`${id}-slot`).replaceWith(
      createNumberField({
        id,
        label: t(key),
        value: 0,
        unit: 's',
        min: 0,
        step: 0.1,
        decimals: 3,
        className: 'export-field',
        onCommit: () => changed(),
      }),
    );
  for (const [id, key, seconds] of [
    ['export-start-frame', 'export.startFrame', 'export-start'],
    ['export-end-frame', 'export.endFrame', 'export-end'],
  ] as const)
    find(`${id}-slot`).replaceWith(
      createNumberField({
        id,
        label: t(key),
        value: 0,
        min: 0,
        step: 1,
        decimals: 0,
        className: 'export-field',
        onCommit: (frame) => {
          find<HTMLInputElement>(seconds).value = String(
            Math.round(frame) / composition.fps,
          );
          changed();
        },
      }),
    );
  const inputs = {
    kind: find<HTMLSelectElement>('export-kind'),
    resolution: find<HTMLSelectElement>('export-resolution'),
    container: find<HTMLSelectElement>('export-container'),
    fps: find<HTMLSelectElement>('export-fps'),
    start: find<HTMLInputElement>('export-start'),
    end: find<HTMLInputElement>('export-end'),
    name: find<HTMLInputElement>('export-name'),
  };
  const startButton = find<HTMLButtonElement>('export-start-button');
  let resolution: number = defaultResolution(composition);
  const show = () => {
    inputs.resolution.value = String(resolution);
    inputs.container.value = settings.container ?? 'auto';
    inputs.kind.value = settings.kind ?? 'video';
    // GIF and sound-only exports fix their own size and rate.
    const plain = (settings.kind ?? 'video') === 'video';
    inputs.resolution.disabled = !plain;
    inputs.container.disabled = !plain;
    inputs.fps.disabled = !plain;
    inputs.fps.value = String(settings.fps);
    syncNumberField(root, 'export-start', settings.start);
    syncNumberField(root, 'export-end', settings.end);
    syncNumberField(
      root,
      'export-start-frame',
      Math.round(settings.start * composition.fps),
    );
    syncNumberField(
      root,
      'export-end-frame',
      Math.round(settings.end * composition.fps),
    );
    inputs.name.value = settings.fileName;
    find('export-size').textContent = t('export.sizeNote', {
      width: formatNumber(settings.width),
      height: formatNumber(settings.height),
    });
  };
  /**
   * V7 (spec 11.2): the range is clamped to the scene with an inline
   * message, never silently; it applies to this export only.
   */
  const clampRange = (rawStart: number, rawEnd: number) => {
    const frame = 1 / composition.fps;
    const notes: string[] = [];
    let start = Math.max(0, Number.isFinite(rawStart) ? rawStart : 0);
    let end = Number.isFinite(rawEnd) ? rawEnd : composition.duration;
    if (end > composition.duration + 1e-9) {
      end = composition.duration;
      notes.push(
        t('export.range.end', { end: formatNumber(composition.duration) }),
      );
    }
    if (start > composition.duration - frame)
      start = Math.max(0, composition.duration - frame);
    if (end <= start + 1e-9) {
      end = Math.min(composition.duration, start + frame);
      notes.push(t('export.range.order'));
    }
    const note = find('export-range-note');
    note.hidden = !notes.length;
    note.textContent = notes.join(' ');
    return { start, end };
  };
  const readKind = (): ExportKind =>
    inputs.kind.value === 'gif' || inputs.kind.value === 'audio'
      ? inputs.kind.value
      : 'video';
  const read = (): ExportSettings => {
    const base: ExportSettings = {
      ...resolutionSize(composition, resolution),
      fps: Number(inputs.fps.value),
      quality: 'high',
      ...clampRange(Number(inputs.start.value), Number(inputs.end.value)),
      fileName: inputs.name.value,
      container: inputs.container.value === 'webm' ? 'webm' : 'auto',
    };
    // M14: a GIF is small and short; a sound-only export has no picture.
    const kind = readKind();
    return kind === 'gif'
      ? gifSettings(base)
      : kind === 'audio'
        ? audioSettings(base)
        : base;
  };
  // EXP-001: say which format will be written, and why.
  let probe = 0;
  const describeFormat = () => {
    const ticket = ++probe;
    find('export-format').textContent = t('export.format.checking');
    const kind = settings.kind ?? 'video';
    if (kind !== 'video') {
      find('export-format').textContent = t(
        kind === 'gif' ? 'export.format.gif' : 'export.format.wav',
        {
          width: formatNumber(settings.width),
          height: formatNumber(settings.height),
        },
      );
      find('export-format').dataset.container = kind === 'gif' ? 'gif' : 'wav';
      return;
    }
    const forced = settings.container === 'webm';
    void (
      forced
        ? Promise.resolve(false)
        : probeMp4(settings.width, settings.height, settings.fps)
    ).then((mp4) => {
      if (ticket !== probe) return;
      const format = find('export-format');
      format.textContent = t(
        mp4
          ? 'export.format.mp4'
          : forced
            ? 'export.format.webmChosen'
            : 'export.format.webm',
      );
      format.dataset.container = mp4 ? 'mp4' : 'webm';
    });
  };
  // EXP-008: block the export while media bytes are missing.
  const checkMissing = async () => {
    const missing = await missingMedia(
      { composition, assets: options.assets, settings },
      await options.store,
    );
    const box = find('export-missing');
    box.hidden = !missing.length;
    box.textContent = missing.length
      ? t('export.missing', { names: missing.join(', ') })
      : '';
    startButton.disabled = missing.length > 0 || run !== null;
  };
  function changed() {
    resolution = Number(inputs.resolution.value);
    settings = read();
    show();
    describeFormat();
    void checkMissing();
  }
  for (const input of [
    inputs.kind,
    inputs.resolution,
    inputs.container,
    inputs.fps,
  ])
    input.onchange = changed;
  const scope = root.querySelector<HTMLSelectElement>('#export-scenes');
  if (scope) {
    scope.value = joined ? 'all' : 'current';
    scope.onchange = () => {
      composition =
        scope.value === 'all' && joined ? joined : options.composition;
      settings = {
        ...defaultSettings(composition, options.projectName),
        ...resolutionSize(composition, resolution),
        fileName: settings.fileName,
        container: settings.container ?? 'auto',
      };
      show();
      describeFormat();
      void checkMissing();
    };
  }
  inputs.name.oninput = () => {
    settings = { ...settings, fileName: inputs.name.value };
  };

  const progress = find('export-progress');
  const status = find('export-status');
  const cancelButton = find<HTMLButtonElement>('export-cancel');
  const setRunning = (running: boolean) => {
    for (const input of Object.values(inputs)) input.disabled = running;
    if (scope) scope.disabled = running;
    startButton.disabled = running;
    cancelButton.hidden = !running;
    progress.hidden = !running;
  };
  find<HTMLFormElement>('export-form').onsubmit = async (event) => {
    event.preventDefault();
    if (run || startButton.disabled) return;
    if (options.allowExport) {
      startButton.disabled = true;
      const refused = await options.allowExport().catch(() => null);
      startButton.disabled = false;
      if (refused) {
        // The owner's sentence and a way to upgrade; the project is saved.
        status.replaceChildren(
          refused,
          ' ',
          Object.assign(document.createElement('a'), {
            href: '/panel/#/credits',
            id: 'export-upgrade',
            textContent: t('export.upgrade'),
          }),
        );
        status.dataset.state = 'limit';
        progress.hidden = false;
        find('export-bar').hidden = true;
        return;
      }
    }
    settings = read();
    setRunning(true);
    find<HTMLProgressElement>('export-bar').value = 0;
    find('export-bar').hidden = false;
    delete status.dataset.state;
    status.textContent = t('export.preparing');
    const started = performance.now();
    run = startExport(
      {
        composition,
        assets: options.assets,
        background: options.background,
        ...(options.masterVolume !== undefined
          ? { masterVolume: options.masterVolume }
          : {}),
        // J1: each joined scene keeps its own background.
        ...(composition === joined
          ? {
              backgrounds: scenes.map((scene, index) => ({
                start: scenes
                  .slice(0, index)
                  .reduce((sum, item) => sum + item.duration, 0),
                color: scene.backgroundColor,
              })),
              // V7 (spec 10.5): transitions across the scene cuts.
              sceneCuts: sceneCuts(scenes),
            }
          : {}),
        settings,
      },
      {
        store: options.store,
        decoder: options.decoder,
        ...(options.prepareCode ? { prepareCode: options.prepareCode } : {}),
        onCodeProgress: ({ done, total }) => {
          const percent = Math.round((done / Math.max(1, total)) * 100);
          find<HTMLProgressElement>('export-bar').value = percent;
          status.textContent = t('export.rendering', {
            percent: formatNumber(percent),
          });
        },
        onProgress: ({ done, total }) => {
          const percent = Math.round((done / total) * 100);
          find<HTMLProgressElement>('export-bar').value = percent;
          const left = remainingSeconds(
            done,
            total,
            performance.now() - started,
          );
          status.textContent = t('export.progress', {
            percent: formatNumber(percent),
            done: formatNumber(done),
            total: formatNumber(total),
            left: left === null ? '—' : formatDuration(Math.ceil(left)),
          });
        },
      },
    );
    void run.result.then(
      (result) => {
        run = null;
        setRunning(false);
        if (!result) {
          options.toast(t('export.cancelled'), 'info');
          return;
        }
        download(result.file, result.fileName);
        void options
          .exported?.(result.fileName.split('.').pop() ?? 'video')
          .catch(() => undefined);
        options.toast(t('export.done', { name: result.fileName }), 'success');
        modal.close();
      },
      (error: unknown) => {
        run = null;
        setRunning(false);
        options.toast(
          t('export.failed', {
            error: error instanceof Error ? error.message : String(error),
          }),
          'error',
        );
        void checkMissing();
      },
    );
  };
  cancelButton.onclick = () => run?.cancel();
  find<HTMLButtonElement>('export-png').onclick = () =>
    void options.renderFrame().then(
      (blob) => download(blob, `${settings.fileName || 'frame'}.png`),
      (error: unknown) => options.toast(String(error), 'error'),
    );
  find<HTMLButtonElement>('export-png-media').onclick = () =>
    void options
      .renderFrame()
      .then((blob) =>
        options.saveFrame?.(blob, `${settings.fileName || 'frame'}.png`),
      )
      .then(
        () => options.toast(t('export.savedToMedia'), 'success'),
        (error: unknown) => options.toast(String(error), 'error'),
      );
  show();
  describeFormat();
  void checkMissing();
  return modal;
}
