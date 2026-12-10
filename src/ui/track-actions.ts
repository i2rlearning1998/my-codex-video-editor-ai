// M14: Duplicate a track and delete a track together with its clips.
// Each is one undo step.
import { clipSchema, type Command, type EditorEngine } from '../core';
import { locateLayer } from '../render/adapter';
import { cloneLayer } from './editing';
import type { EditorSession } from './session';

const find = (session: EditorSession, trackId: string) => {
  const track = session.source.composition.tracks.find(
    (item) => item.id === trackId,
  );
  if (!track) throw new Error('Unknown track');
  return track;
};

/** Copies a track with all its clips (and their layers) just above it. */
export function duplicateTrack(
  engine: EditorEngine,
  session: EditorSession,
  trackId: string,
): string {
  session.setPlaying(false);
  const track = find(session, trackId);
  const composition = session.source.composition;
  const sorted = [...composition.tracks].sort((a, b) => a.order - b.order);
  const index = sorted.findIndex((item) => item.id === trackId);
  const fresh = crypto.randomUUID();
  const commands: Command[] = [
    {
      type: 'CREATE_TRACK',
      compositionId: composition.id,
      track: {
        id: fresh,
        name: `${track.name} copy`.slice(0, 120),
        type: track.type,
        order: composition.tracks.length,
        enabled: track.enabled,
        locked: false,
        muted: track.muted,
        clips: [],
        ...(track.volume === undefined ? {} : { volume: track.volume }),
      } as never,
    },
    {
      type: 'MOVE_TRACK',
      compositionId: composition.id,
      trackId: fresh,
      index: index + 1,
    },
  ];
  for (const clip of track.clips) {
    const found = locateLayer(composition.layers, clip.layerId);
    if (!found) continue;
    const copy = cloneLayer(found.layer);
    commands.push({
      type: 'CREATE_LAYER',
      compositionId: composition.id,
      parentId: found.parent?.id ?? null,
      layer: copy,
    });
    const clipCopy = clipSchema.parse(clip);
    clipCopy.id = crypto.randomUUID();
    clipCopy.layerId = copy.id;
    commands.push({
      type: 'CREATE_CLIP',
      compositionId: composition.id,
      trackId: fresh,
      clip: clipCopy,
    });
  }
  engine.commands.transaction('Duplicate track', commands);
  return fresh;
}

/** How many clips a delete would take with it (the menu warns above zero). */
export const trackClipCount = (session: EditorSession, trackId: string) =>
  find(session, trackId).clips.length;

/** Deletes the track and every clip on it, with their layers. */
export function deleteTrack(
  engine: EditorEngine,
  session: EditorSession,
  trackId: string,
): void {
  session.setPlaying(false);
  const track = find(session, trackId);
  if (track.locked) throw new Error('Track is locked');
  const compositionId = session.source.composition.id;
  const commands: Command[] = [];
  for (const layerId of new Set(track.clips.map((clip) => clip.layerId))) {
    commands.push({ type: 'DELETE_LAYER', compositionId, layerId });
  }
  commands.push({ type: 'DELETE_TRACK', compositionId, trackId });
  engine.commands.transaction('Delete track', commands);
}
