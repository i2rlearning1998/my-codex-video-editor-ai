// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  EditorEngine,
  createLayer,
  createProject,
  validateProject,
  type Clip,
} from '../src/core';
import { EditorSession } from '../src/ui/session';
import {
  deleteTrack,
  duplicateTrack,
  trackClipCount,
} from '../src/ui/track-actions';

function setup(locked = false) {
  const project = createProject();
  project.assets.push({
    id: 'asset',
    name: 'Footage',
    type: 'video',
    source: { kind: 'local', reference: 'footage.mp4' },
    duration: 20,
    metadata: {},
  });
  const layers = ['a', 'b'].map((n) => {
    const l = createLayer(`layer-${n}`, 'video', `Clip ${n}`);
    l.assetId = 'asset';
    return l;
  });
  const clips: Clip[] = layers.map((l, i) => ({
    id: `clip-${i}`,
    name: `clip-${i}`,
    layerId: l.id,
    assetId: 'asset',
    startTime: i * 4,
    duration: 4,
    sourceIn: 0,
    sourceOut: 4,
    enabled: true,
    speed: 1,
    transitionMetadata: {},
    effectMetadata: {},
    metadata: {},
  }));
  project.compositions[0]!.layers = layers;
  project.compositions[0]!.tracks = [
    {
      id: 'video-1',
      name: 'Video 1',
      type: 'video',
      order: 0,
      enabled: true,
      locked,
      muted: false,
      clips,
    },
  ];
  const engine = new EditorEngine(validateProject(project));
  return { engine, session: new EditorSession(engine) };
}
const comp = (e: EditorEngine) => e.state.compositions[0]!;

describe('[M14] track duplicate and delete', () => {
  it('duplicates a track with its clips and layers as one undo step', () => {
    const { engine, session } = setup();
    const fresh = duplicateTrack(engine, session, 'video-1');
    const copy = comp(engine).tracks.find((t) => t.id === fresh)!;
    expect(comp(engine).tracks).toHaveLength(2);
    expect(comp(engine).tracks[1]!.id).toBe(fresh);
    expect(copy.clips).toHaveLength(2);
    expect(comp(engine).layers).toHaveLength(4);
    expect(copy.clips.map((c) => c.layerId)).not.toContain('layer-a');
    expect(engine.history.undo).toHaveLength(1);
    engine.undo();
    expect(comp(engine).tracks).toHaveLength(1);
    expect(comp(engine).layers).toHaveLength(2);
  });

  it('deletes a track with its clips and undoes in one step', () => {
    const { engine, session } = setup();
    expect(trackClipCount(session, 'video-1')).toBe(2);
    deleteTrack(engine, session, 'video-1');
    expect(comp(engine).tracks).toHaveLength(0);
    expect(comp(engine).layers).toHaveLength(0);
    engine.undo();
    expect(comp(engine).tracks).toHaveLength(1);
    expect(comp(engine).layers).toHaveLength(2);
  });

  it('refuses to delete a locked track', () => {
    const { engine, session } = setup(true);
    expect(() => deleteTrack(engine, session, 'video-1')).toThrow(/locked/);
    expect(comp(engine).tracks).toHaveLength(1);
  });
});
