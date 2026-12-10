// M14: speed ramp. A clip's speed is one number, so a ramp is made of a few
// short pieces of the same clip, each at its own constant speed, laid end to
// end. Every piece is an ordinary clip: playback, audio and export need no
// change. Pure: no DOM, no engine.
import { MAX_CLIP_SPEED, MIN_CLIP_SPEED } from './timeline';

export const RAMP_STEPS = 8;
export const MAX_RAMP_STEPS = 24;

export type RampEase = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
const EASE: Record<RampEase, (t: number) => number> = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
};

export interface RampSegment {
  /** Where in the source this piece starts and ends (seconds). */
  readonly sourceIn: number;
  readonly sourceOut: number;
  readonly speed: number;
  /** Placement on the timeline. */
  readonly startTime: number;
  readonly duration: number;
}
export interface RampInput {
  readonly startTime: number;
  readonly sourceIn: number;
  readonly sourceOut: number;
  readonly reversed?: boolean;
}
export interface RampOptions {
  readonly from: number;
  readonly to: number;
  readonly steps?: number;
  readonly ease?: RampEase;
}

const clampSpeed = (v: number) =>
  Math.max(MIN_CLIP_SPEED, Math.min(MAX_CLIP_SPEED, v));

/** The pieces of a ramp, in timeline order. Throws a plain sentence on bad input. */
export function planSpeedRamp(
  clip: RampInput,
  options: RampOptions,
): RampSegment[] {
  const { from, to } = options;
  if (!Number.isFinite(from) || !Number.isFinite(to))
    throw new RangeError('Start and end speed must be numbers');
  if (
    from < MIN_CLIP_SPEED ||
    to < MIN_CLIP_SPEED ||
    from > MAX_CLIP_SPEED ||
    to > MAX_CLIP_SPEED
  )
    throw new RangeError(
      `Speed must be between ${MIN_CLIP_SPEED}x and ${MAX_CLIP_SPEED}x`,
    );
  const steps = options.steps ?? RAMP_STEPS;
  if (!Number.isInteger(steps) || steps < 2 || steps > MAX_RAMP_STEPS)
    throw new RangeError(`A ramp has 2 to ${MAX_RAMP_STEPS} steps`);
  const span = clip.sourceOut - clip.sourceIn;
  if (!(span > 0)) throw new RangeError('The clip has no length');
  const ease = EASE[options.ease ?? 'ease-in-out'];
  const slice = span / steps;
  const out: RampSegment[] = [];
  let at = clip.startTime;
  for (let k = 0; k < steps; k++) {
    const speed = clampSpeed(from + (to - from) * ease((k + 0.5) / steps));
    // A reversed clip plays its source backwards: its first piece is the end.
    const hi = clip.reversed
      ? clip.sourceOut - k * slice
      : clip.sourceIn + (k + 1) * slice;
    const lo = hi - slice;
    const duration = slice / speed;
    out.push({
      sourceIn: Math.max(0, lo),
      sourceOut: Math.max(Math.max(0, lo) + 1e-9, hi),
      speed,
      startTime: at,
      duration,
    });
    at += duration;
  }
  return out;
}

/** Total timeline length of a ramp. */
export function rampDuration(segments: readonly RampSegment[]): number {
  return segments.reduce((sum, s) => sum + s.duration, 0);
}
