// M14: Speed ramp on the selected clip (cut it into pieces with rising or
// falling speed). One undo step. Refuses, in words, when the clip is not
// alone on its place or the longer result would run into the next clip.
import { clipSchema, type Command, type EditorEngine } from '../core';
import { locateLayer } from '../render/adapter';
import { planSpeedRamp, rampDuration, type RampEase } from '../core/speed-ramp';
import { cloneLayer, selectedClips } from './editing';
import type { EditorSession } from './session';

export function applySpeedRamp(
  engine: EditorEngine,
  session: EditorSession,
  from: number,
  to: number,
  ease: RampEase = 'ease-in-out',
  steps = 8,
): void {
  session.setPlaying(false);
  const picked = selectedClips(session.source, session.selectedIds);
  if (picked.length !== 1) throw new Error('Select one clip to ramp its speed');
  const { clip, track } = picked[0]!;
  const meta = (clip as unknown as { metadata: Record<string, unknown> })
    .metadata;
  const source = session.source;
  if (meta.freezeFrame !== undefined)
    throw new Error('A frozen frame has no speed to ramp');
  const plan = planSpeedRamp(
    {
      startTime: clip.startTime,
      sourceIn: clip.sourceIn,
      sourceOut: clip.sourceOut,
      reversed: meta.reversed === true,
    },
    { from, to, ease, steps },
  );
  const end = clip.startTime + rampDuration(plan);
  const oldEnd = clip.startTime + clip.duration;
  if (
    end > oldEnd + 1e-9 &&
    track.clips.some(
      (other) =>
        other.id !== clip.id &&
        other.startTime >= oldEnd - 1e-9 &&
        other.startTime < end - 1e-9,
    )
  )
    throw new Error(
      'Not enough room: the slower clip would overlap the next clip',
    );
  const compositionId = source.composition.id;
  const found = locateLayer(source.composition.layers, clip.layerId);
  if (!found) throw new Error('Select one clip to ramp its speed');
  const layer = found.layer;
  const first = plan[0]!;
  const commands: Command[] = [
    {
      type: 'SET_CLIP_TIMING',
      compositionId,
      clipId: clip.id,
      startTime: first.startTime,
      duration: first.duration,
      sourceIn: first.sourceIn,
      sourceOut: first.sourceOut,
    },
    {
      type: 'SET_CLIP_SPEED',
      compositionId,
      clipId: clip.id,
      speed: first.speed,
    },
  ];
  for (const piece of plan.slice(1)) {
    const copy = cloneLayer(layer);
    copy.startTime = piece.startTime;
    copy.duration = piece.duration;
    commands.push({
      type: 'CREATE_LAYER',
      compositionId,
      parentId: found.parent?.id ?? null,
      layer: copy,
    });
    const clipCopy = clipSchema.parse(clip);
    clipCopy.id = crypto.randomUUID();
    clipCopy.layerId = copy.id;
    clipCopy.startTime = piece.startTime;
    clipCopy.duration = piece.duration;
    clipCopy.sourceIn = piece.sourceIn;
    clipCopy.sourceOut = piece.sourceOut;
    clipCopy.speed = piece.speed;
    commands.push({
      type: 'CREATE_CLIP',
      compositionId,
      trackId: track.id,
      clip: clipCopy,
    });
  }
  engine.commands.transaction('Speed ramp', commands);
}

/** The small form in the Speed tab: from speed, to speed, how it eases, Apply. */
export function rampControls(
  label: (key: string) => string,
  apply: (from: number, to: number, ease: RampEase) => void,
): HTMLElement {
  const box = document.createElement('div');
  box.className = 'right-speed-ramp';
  box.dataset.speedRamp = '1';
  const title = document.createElement('b');
  title.textContent = label('right.ramp.title');
  const hint = document.createElement('p');
  hint.className = 'right-hint';
  hint.textContent = label('right.ramp.hint');
  const field = (
    id: string,
    key: string,
    values: readonly string[],
    value: string,
  ) => {
    const wrap = document.createElement('label');
    wrap.className = 'fx-setting-label';
    wrap.htmlFor = id;
    wrap.textContent = label(key);
    const select = document.createElement('select');
    select.id = id;
    for (const v of values) {
      const option = document.createElement('option');
      option.value = v;
      option.textContent = id.endsWith('ease')
        ? label(`right.ramp.ease.${v}`)
        : `${v}x`;
      select.append(option);
    }
    select.value = value;
    wrap.append(select);
    return { wrap, select };
  };
  const speeds = ['0.25', '0.5', '1', '1.5', '2', '4', '8'];
  const from = field('right-ramp-from', 'right.ramp.from', speeds, '1');
  const to = field('right-ramp-to', 'right.ramp.to', speeds, '4');
  const ease = field(
    'right-ramp-ease',
    'right.ramp.easeLabel',
    ['linear', 'ease-in', 'ease-out', 'ease-in-out'],
    'ease-in-out',
  );
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'secondary';
  button.dataset.action = 'right-speed-ramp';
  button.textContent = label('right.ramp.apply');
  button.onclick = () =>
    apply(
      Number(from.select.value),
      Number(to.select.value),
      ease.select.value as RampEase,
    );
  box.append(title, hint, from.wrap, to.wrap, ease.wrap, button);
  return box;
}
