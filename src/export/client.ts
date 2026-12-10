// W5-A main-thread side of export: pre-flight, media and audio preparation, the
// worker's lifetime, progress, cancel and the download. No engine access: it reads
// the composition snapshot it is given.
import type { Asset, Composition, DeepReadonly, SceneCut } from '../core';
import { cameraBackgroundAssets } from '../camera/shots';
import {
  assetFingerprint,
  listAudibleClips,
  mediaKey,
  soundSource,
  type AudioDecoder,
  type MediaStore,
  type PreviewAsset,
} from '../media';
import { decodeGif, type GifFrames } from '../media/gif';
import { mixdown } from './mixdown';
import { encodeWav } from './wav';
import {
  usedAssetIds,
  validateSettings,
  type ExportContainer,
  type ExportSettings,
} from './settings';
import type { ExportJob, WorkerMessage } from './worker';

export interface ExportInput {
  /** Project settings.masterVolume; absent is unity. */
  masterVolume?: number;
  composition: DeepReadonly<Composition>;
  assets: readonly DeepReadonly<Asset>[];
  background: string;
  /** J1: joined scenes keep their own backgrounds (start times in seconds). */
  backgrounds?: readonly { start: number; color: string }[];
  /** V7: transitions across the cuts of joined scenes. */
  sceneCuts?: readonly SceneCut[];
  settings: ExportSettings;
}
export interface ExportProgress {
  done: number;
  total: number;
}
export interface ExportResult {
  container: ExportContainer;
  videoCodec: string;
  audioCodec: string | null;
  fileName: string;
  file: Blob;
}

const MIME: Record<ExportContainer, string> = {
  mp4: 'video/mp4',
  webm: 'video/webm',
  gif: 'image/gif',
  wav: 'audio/wav',
};

/** Reads an asset's bytes, restoring its MIME type (OPFS files lose it). */
async function bytesOf(
  store: MediaStore,
  asset: PreviewAsset,
): Promise<Blob | null> {
  const fingerprint = assetFingerprint(asset);
  const blob = fingerprint ? await store.read(mediaKey(fingerprint)) : null;
  return blob && !blob.type && typeof asset.metadata.mimeType === 'string'
    ? blob.slice(0, blob.size, asset.metadata.mimeType)
    : blob;
}

/**
 * EXP-008: names of the media used in the range whose bytes this browser lacks.
 * Detached audio needs its source video's bytes.
 */
export async function missingMedia(
  input: Pick<ExportInput, 'composition' | 'assets' | 'settings'>,
  store: MediaStore | null,
): Promise<string[]> {
  const assets = input.assets as unknown as readonly PreviewAsset[];
  const missing: string[] = [];
  for (const id of usedAssetIds(
    input.composition,
    input.settings.start,
    input.settings.end,
  )) {
    const asset = input.assets.find((item) => item.id === id);
    if (!asset || !['video', 'audio', 'image'].includes(asset.type)) continue;
    // I1.7: media deleted from the library counts as missing.
    if (
      (asset as unknown as { metadata: Record<string, unknown> }).metadata
        .removed === true
    ) {
      missing.push(asset.name);
      continue;
    }
    const source = soundSource(asset as unknown as PreviewAsset, assets);
    const present =
      store && source ? (await bytesOf(store, source)) !== null : false;
    if (!present) missing.push(asset.name);
  }
  return missing;
}

/** Images are decoded here: workers cannot decode SVG. */
async function decodeImage(blob: Blob): Promise<ImageBitmap | null> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return await createImageBitmap(image);
  } catch {
    // ROUND-C2: a sandboxed card may not load blob: images; raster files
    // decode straight from their bytes.
    return createImageBitmap(blob).catch(() => null);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface ExportRun {
  readonly result: Promise<ExportResult | null>;
  cancel(): void;
}

/** Starts an export. The result is null when cancelled. */
export function startExport(
  input: ExportInput,
  deps: {
    store: Promise<MediaStore | null>;
    decoder: AudioDecoder;
    onProgress(progress: ExportProgress): void;
    onPhase?(phase: 'preparing' | 'rendering' | 'encoding'): void;
    /**
     * X1: bakes the composition's code animations at Full quality before
     * the worker reads their frames (progress over all their frames).
     */
    prepareCode?(
      composition: DeepReadonly<Composition>,
      progress: (done: number, total: number) => void,
      cancelled: () => boolean,
    ): Promise<void>;
    onCodeProgress?(progress: ExportProgress): void;
    /**
     * ROUND-C2 (D-437): renders in this page instead of a worker (the MCP
     * export card, where a sandboxed frame may not start one). The file
     * stays in memory; fonts load from `fontBase`.
     */
    inPage?: {
      readonly fontBase: string;
      /** ROUND-C3: baked code frames kept in memory (the export card). */
      readonly codeStore?: MediaStore;
    };
  },
): ExportRun {
  let worker: Worker | null = null;
  let cancelled = false;
  let stopPage: (() => void) | null = null;
  let settle: ((result: ExportResult | null) => void) | null = null;
  const result = (async (): Promise<ExportResult | null> => {
    const settings = validateSettings(
      input.settings,
      input.composition.duration,
    );
    const store = await deps.store;
    const missing = await missingMedia(input, store);
    if (missing.length) throw new Error(`Missing media: ${missing.join(', ')}`);
    if (deps.prepareCode) {
      deps.onPhase?.('rendering');
      await deps.prepareCode(
        input.composition,
        (done, total) => deps.onCodeProgress?.({ done, total }),
        () => cancelled,
      );
      if (cancelled) return null;
    }
    deps.onPhase?.('preparing');
    // Only one finished export is kept in storage at a time.
    if (store)
      for (const key of await store.keys())
        if (key.startsWith('exports/')) await store.remove(key);
    const assets = input.assets as unknown as readonly PreviewAsset[];
    // FINAL3 C3: camera backgrounds included in the render are used too.
    const used = [
      ...new Set([
        ...usedAssetIds(input.composition, settings.start, settings.end),
        ...cameraBackgroundAssets(input.composition as never),
      ]),
    ];
    const videos: Record<string, Blob> = {};
    const images: Record<string, ImageBitmap> = {};
    const gifs: Record<string, GifFrames> = {};
    for (const id of used) {
      const asset = assets.find((item) => item.id === id);
      if (!asset || !store) continue;
      const blob = await bytesOf(store, asset);
      if (!blob) continue;
      if (asset.type === 'video') videos[id] = blob;
      if (asset.type === 'image') {
        const bitmap = await decodeImage(blob);
        if (bitmap) images[id] = bitmap;
        // VID-008: an animated GIF exports every frame, by the clip's time.
        if (
          typeof (asset.metadata as { gifLoop?: unknown }).gifLoop === 'number'
        ) {
          const gif = await decodeGif(blob);
          if (gif) gifs[id] = gif;
        }
      }
    }
    const audio = await mixdown(
      listAudibleClips(input.composition, assets, [], input.masterVolume ?? 1),
      deps.decoder,
      settings.start,
      settings.end,
    );
    if (cancelled) return null;
    if (settings.kind === 'audio') {
      // M14: sound only. No picture is drawn and no worker starts.
      if (!audio) throw new Error('There is no sound in this range to export');
      deps.onPhase?.('encoding');
      const wav = encodeWav(audio.channels, audio.sampleRate);
      deps.onProgress({ done: 1, total: 1 });
      return {
        container: 'wav',
        videoCodec: '',
        audioCodec: 'pcm',
        fileName: `${settings.fileName}.wav`,
        file: new Blob([wav as BlobPart], { type: MIME.wav }),
      };
    }
    deps.onPhase?.('encoding');
    const job: ExportJob = {
      id: crypto.randomUUID(),
      composition: input.composition,
      assets: input.assets,
      background: input.background,
      ...(input.backgrounds ? { backgrounds: input.backgrounds } : {}),
      ...(input.sceneCuts?.length ? { sceneCuts: input.sceneCuts } : {}),
      settings,
      videos,
      images,
      ...(Object.keys(gifs).length ? { gifs } : {}),
      // Copies: the rendered buffer's channel views must not be detached.
      audio: audio && {
        sampleRate: audio.sampleRate,
        channels: audio.channels.map((channel) => channel.slice()),
      },
    };
    let finish: {
      resolve(result: ExportResult | null): void;
      reject(error: Error): void;
    } | null = null;
    const finished = new Promise<ExportResult | null>((resolve, reject) => {
      settle = resolve;
      finish = { resolve, reject };
    });
    const onMessage = async (message: WorkerMessage) => {
      const { resolve, reject } = finish!;
      if (message.type === 'progress') deps.onProgress(message);
      else if (message.type === 'cancelled') resolve(null);
      else if (message.type === 'error') reject(new Error(message.message));
      else if (message.type === 'done') {
        const file = message.bytes
          ? new Blob([message.bytes], { type: MIME[message.container] })
          : await store?.read(message.key!);
        if (!file) {
          reject(new Error('The exported file could not be read back'));
          return;
        }
        resolve({
          container: message.container,
          videoCodec: message.videoCodec,
          audioCodec: message.audioCodec,
          fileName: `${settings.fileName}.${message.container}`,
          file: file.type
            ? file
            : file.slice(0, file.size, MIME[message.container]),
        });
      }
    };
    if (deps.inPage) {
      const { renderJob } = await import('./render-job');
      let stop = false;
      stopPage = () => (stop = true);
      void renderJob(job, {
        post: (message) => void onMessage(message),
        cancelled: () => stop,
        fontBase: deps.inPage.fontBase,
        opfs: false,
        ...(deps.inPage.codeStore ? { codeStore: deps.inPage.codeStore } : {}),
      }).catch((error: unknown) =>
        finish!.reject(
          error instanceof Error ? error : new Error(String(error)),
        ),
      );
      return await finished;
    }
    worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onerror = (event) =>
      finish!.reject(new Error(event.message || 'Export worker failed'));
    worker.onmessage = (event: MessageEvent<WorkerMessage>) =>
      void onMessage(event.data);
    worker.postMessage({ type: 'start', job }, [
      ...Object.values(images),
      ...Object.values(gifs).flatMap((gif) => gif.frames),
      ...(job.audio?.channels.map((channel) => channel.buffer) ?? []),
    ]);
    try {
      return await finished;
    } finally {
      worker.terminate();
      worker = null;
    }
  })();
  return {
    result,
    cancel() {
      cancelled = true;
      stopPage?.();
      worker?.postMessage({ type: 'cancel' });
      // A worker stuck in a long decode still ends; the file is removed below.
      setTimeout(() => {
        if (!worker) return;
        worker.terminate();
        worker = null;
        settle?.(null);
      }, 3000);
    },
  };
}

/** Asks a worker whether MP4 (H.264 + AAC) can be encoded at this size. */
export async function probeMp4(
  width: number,
  height: number,
  fps: number,
): Promise<boolean> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), {
    type: 'module',
  });
  try {
    return await new Promise<boolean>((resolve) => {
      worker.onmessage = (event: MessageEvent<WorkerMessage>) =>
        resolve(event.data.type === 'probe' && event.data.mp4);
      worker.onerror = () => resolve(false);
      worker.postMessage({ type: 'probe', width, height, fps });
    });
  } finally {
    worker.terminate();
  }
}

/** Saves a blob through the browser's download. */
export function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
