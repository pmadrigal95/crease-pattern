/**
 * Values that ease linearly toward a target over a time (the Work star's assembly and explosion,
 * src/components/site/work-model.ts). Pure: one step at a time on the performance.now() clock.
 */
export interface Tween {
  from: number;
  to: number;
  /** ms, performance.now(). */
  start: number;
  /** 0 jumps straight to `to`. */
  ms: number;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Moves each value with a tween to where its tween is at `now`, and drops the tweens that have
 * arrived. Returns whether any value still moves.
 */
export const stepTweens = <K extends string>(
  values: Record<K, number>,
  tweens: Partial<Record<K, Tween>>,
  now: number,
): boolean => {
  let moving = false;
  for (const key of Object.keys(tweens) as K[]) {
    const t = tweens[key];
    if (!t) continue;
    const k = t.ms ? clamp01((now - t.start) / t.ms) : 1;
    values[key] = t.from + (t.to - t.from) * k;
    if (k < 1) moving = true;
    else delete tweens[key];
  }
  return moving;
};
