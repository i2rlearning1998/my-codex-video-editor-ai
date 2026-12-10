// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  EditorEngine,
  createLayer,
  createProject,
  validateProject,
  type Clip,
} from '../src/core';
import { planSpeedRamp, rampDuration } from '../src/core/speed-ramp';
import { clipSourceTime } from '../src/core/timeline';
import { applySpeedRamp } from '../src/ui/speed-ramp';
import { EditorSession } from '../src/ui/session';

describe('M14 speed ramp: the plan', () => {
  const clip = { startTime: 2, sourceIn: 1, sourceOut: 9 };
  it('covers the whole source once, in order, with no gap and no overlap', () => {
    const plan = planSpeedRamp(clip, { from: 1, to: 4, steps: 8 });
    expect(plan).toHaveLength(8);
    expect(plan[0]!.sourceIn).toBeCloseTo(1);
    expect(plan[7]!.sourceOut).toBeCloseTo(9);
    for (let i = 1; i < 8; i++) {
      expect(plan[i]!.sourceIn).toBeCloseTo(plan[i - 1]!.sourceOut);
      expect(plan[i]!.startTime).toBeCloseTo(
        plan[i - 1]!.startTime + plan[i - 1]!.duration,
      );
    }
    expect(plan[0]!.startTime).toBe(2);
  });
  it('speeds up from the first piece to the last, and the end is shorter than 1x', () => {
    const plan = planSpeedRamp(clip, { from: 1, to: 4, ease: 'linear' });
    expect(plan[0]!.speed).toBeLessThan(plan[7]!.speed);
    expect(plan.every((s, i) => i === 0 || s.speed >= plan[i - 1]!.speed)).toBe(
      true,
    );
    expect(rampDuration(plan)).toBeLessThan(8);
    expect(rampDuration(plan)).toBeGreaterThan(2);
  });
  it('slowing down makes it longer; same speed gives the same length', () => {
    expect(
      rampDuration(planSpeedRamp(clip, { from: 1, to: 0.25 })),
    ).toBeGreaterThan(8);
    expect(rampDuration(planSpeedRamp(clip, { from: 2, to: 2 }))).toBeCloseTo(
      4,
    );
  });
  it('a reversed clip starts at the end of its source', () => {
    const plan = planSpeedRamp({ ...clip, reversed: true }, { from: 1, to: 2 });
    expect(plan[0]!.sourceOut).toBeCloseTo(9);
    expect(plan[7]!.sourceIn).toBeCloseTo(1);
  });
  it('bad input is refused in a sentence', () => {
    expect(() => planSpeedRamp(clip, { from: 0, to: 2 })).toThrow(/between/);
    expect(() => planSpeedRamp(clip, { from: 1, to: 99 })).toThrow(/between/);
    expect(() => planSpeedRamp(clip, { from: 1, to: 2, steps: 1 })).toThrow(
      /steps/,
    );
    expect(() => planSpeedRamp(clip, { from: NaN, to: 2 })).toThrow(/numbers/);
    expect(() =>
      planSpeedRamp({ ...clip, sourceOut: 1 }, { from: 1, to: 2 }),
    ).toThrow(/length/);
  });
});

function setup(extra?: Clip) {
  const project = createProject();
  project.assets.push({
    id: 'asset',
    name: 'Footage',
    type: 'video',
    source: { kind: 'local', reference: 'footage.mp4' },
    duration: 20,
    metadata: {},
  });
  const layer = createLayer('layer-a', 'video', 'Main');
  layer.assetId = 'asset';
  const base = (id: string, layerId: string, startTime: number): Clip => ({
    id,
    name: id,
    layerId,
    assetId: 'asset',
    startTime,
    duration: 4,
    sourceIn: 0,
    sourceOut: 4,
    enabled: true,
    speed: 1,
    transitionMetadata: {},
    effectMetadata: {},
    metadata: {},
  });
  const layers = [layer];
  const clips = [base('clip-a', layer.id, 0)];
  if (extra) {
    const l2 = createLayer('layer-b', 'video', 'Next');
    l2.assetId = 'asset';
    layers.push(l2);
    clips.push({ ...extra, layerId: l2.id });
  }
  project.compositions[0]!.layers = layers;
  project.compositions[0]!.tracks = [
    {
      id: 'video-1',
      name: 'Video 1',
      type: 'video',
      order: 0,
      enabled: true,
      locked: false,
      muted: false,
      clips,
    },
  ];
  const engine = new EditorEngine(validateProject(project));
  const session = new EditorSession(engine);
  session.select('layer-a');
  return { engine, session };
}

describe('M14 speed ramp: on a real clip', () => {
  it('cuts the clip into pieces in one undo step and keeps all source time', () => {
    const { engine, session } = setup();
    applySpeedRamp(engine, session, 1, 3, 'linear', 6);
    const clips = engine.state.compositions[0]!.tracks[0]!.clips;
    expect(clips).toHaveLength(6);
    expect(engine.history.undo).toHaveLength(1);
    const sorted = [...clips].sort((a, b) => a.startTime - b.startTime);
    let source = 0;
    for (const c of sorted) {
      expect(c.sourceIn).toBeCloseTo(source);
      source = c.sourceOut;
      expect(c.duration).toBeCloseTo((c.sourceOut - c.sourceIn) / c.speed);
    }
    expect(source).toBeCloseTo(4);
    // playing through the middle of the ramp shows the right moment of the source
    const mid = sorted[3]!;
    expect(clipSourceTime(mid, mid.startTime + mid.duration / 2)).toBeCloseTo(
      (mid.sourceIn + mid.sourceOut) / 2,
    );
    engine.undo();
    expect(engine.state.compositions[0]!.tracks[0]!.clips).toHaveLength(1);
    expect(engine.state.compositions[0]!.tracks[0]!.clips[0]!.speed).toBe(1);
  });
  it('refuses a slow-down that would run into the next clip', () => {
    const next = {
      id: 'clip-b',
      name: 'b',
      layerId: 'x',
      assetId: 'asset',
      startTime: 4.2,
      duration: 2,
      sourceIn: 0,
      sourceOut: 2,
      enabled: true,
      speed: 1,
      transitionMetadata: {},
      effectMetadata: {},
      metadata: {},
    } as Clip;
    const { engine, session } = setup(next);
    expect(() => applySpeedRamp(engine, session, 1, 0.25)).toThrow(
      /Not enough room/,
    );
    expect(engine.state.compositions[0]!.tracks[0]!.clips).toHaveLength(2);
    expect(() => applySpeedRamp(engine, session, 2, 4)).not.toThrow();
  });
  it('needs exactly one clip selected', () => {
    const { engine, session } = setup();
    session.selectMany([]);
    expect(() => applySpeedRamp(engine, session, 1, 2)).toThrow(/one clip/);
  });
});
