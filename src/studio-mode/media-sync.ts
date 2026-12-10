// Studio: the files a video uses live in the person's Studio storage, not only in one browser. When a video is saved, the
// files the Core does not have yet are sent (by content fingerprint, so a file is stored once); when a video is opened in a
// browser that does not have a file, it is fetched first. So the same video opens on any device without "Reconnect media".
import type { CloudBackend } from '../host-api/cloud';
import { assetFingerprint, mediaKey } from '../media/import';
import { openMediaStore } from '../media/store';

interface AssetLike {
  readonly name?: string;
  readonly source: { readonly kind: string; readonly reference: string };
  readonly metadata?: Readonly<Record<string, unknown>>;
}

const assetsOf = (project: unknown): AssetLike[] => {
  const list = (project as { assets?: unknown } | null)?.assets;
  return Array.isArray(list)
    ? (list as AssetLike[]).filter(
        (a) =>
          a &&
          typeof a === 'object' &&
          a.source &&
          typeof a.source.reference === 'string' &&
          a.metadata?.removed !== true,
      )
    : [];
};

/** Before the editor opens: bring the files this saved video uses into this browser (a miss is left to "Reconnect media"). */
export async function hydrateMedia(
  documentText: string,
  cloud: CloudBackend,
): Promise<number> {
  let project: unknown;
  try {
    project = JSON.parse(documentText);
  } catch {
    return 0;
  }
  const store = await openMediaStore().catch(() => null);
  if (!store) return 0;
  let fetched = 0;
  for (const asset of assetsOf(project)) {
    const fingerprint = assetFingerprint(asset);
    if (!fingerprint || (await store.has(mediaKey(fingerprint)))) continue;
    try {
      await store.write(
        mediaKey(fingerprint),
        await cloud.downloadMedia(fingerprint),
      );
      fetched += 1;
    } catch {
      /* not in the Core either: the editor's own reconnect step explains it */
    }
  }
  return fetched;
}

/** After a save: send every file of this video the Core does not have yet. Returns how many were sent. */
export async function pushMedia(
  project: unknown,
  cloud: CloudBackend,
): Promise<number> {
  const store = await openMediaStore().catch(() => null);
  if (!store) return 0;
  const files = new Map<string, AssetLike>();
  for (const asset of assetsOf(project)) {
    const fingerprint = assetFingerprint(asset);
    if (fingerprint) files.set(fingerprint, asset);
  }
  if (!files.size) return 0;
  const have = await cloud.hasMedia([...files.keys()]);
  let sent = 0;
  for (const [fingerprint, asset] of files) {
    if (have.has(fingerprint)) continue;
    const blob = await store.read(mediaKey(fingerprint));
    if (!blob) continue;
    const meta = asset.metadata ?? {};
    await cloud.uploadMedia(fingerprint, blob, {
      name:
        typeof meta.fileName === 'string'
          ? meta.fileName
          : (asset.name ?? fingerprint),
      mimeType: typeof meta.mimeType === 'string' ? meta.mimeType : blob.type,
      size: blob.size,
    });
    sent += 1;
  }
  return sent;
}
