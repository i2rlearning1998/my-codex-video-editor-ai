import { describe, expect, it } from 'vitest';
import { outsideRange, resolveSelection } from '../src/editor-chat';

const make = () => {
  const comp = {
    id: 'scene-1',
    name: 'Scene',
    width: 1920,
    height: 1080,
    fps: 30,
    duration: 20,
    layers: [],
    tracks: [
      {
        id: 't1',
        clips: [
          { id: 'in', layerId: 'L1', startTime: 2, duration: 4 },
          { id: 'out', layerId: 'L2', startTime: 10, duration: 4 },
        ],
      },
    ],
  };
  const state = { compositions: [comp] } as never;
  return { state, comp };
};

describe('[M14] chat time range', () => {
  it('describes the range and the clips inside it for the model', () => {
    const { state, comp } = make();
    const found = resolveSelection(
      state,
      [{ kind: 'range', id: comp.id, sceneId: comp.id, from: 0, to: 8 }],
      comp.id,
    )!;
    expect(found[0]!.text).toContain('Change ONLY');
    expect(found[0]!.text).toContain('"id":"in"');
    expect(found[0]!.text).not.toContain('"id":"out"');
  });

  it('refuses edits on clips outside the chosen range', () => {
    const { state, comp } = make();
    const range = [{ from: 0, to: 8, sceneId: comp.id }];
    const ok = {
      type: 'SET_CLIP_SPEED',
      compositionId: comp.id,
      clipId: 'in',
      speed: 2,
    };
    const bad = {
      type: 'SET_CLIP_SPEED',
      compositionId: comp.id,
      clipId: 'out',
      speed: 2,
    };
    const scene = {
      type: 'SET_COMPOSITION_BACKGROUND',
      compositionId: comp.id,
    };
    expect(outsideRange(state, [ok], range)).toEqual([]);
    expect(outsideRange(state, [bad], range)[0]).toMatch(
      /outside the chosen time range/,
    );
    expect(outsideRange(state, [scene], range)[0]).toMatch(/not about a clip/);
    expect(outsideRange(state, [bad], [])).toEqual([]);
  });
});
