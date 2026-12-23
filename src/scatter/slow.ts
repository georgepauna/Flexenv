// What is long in the making and made once for a land: how it lies, its fields. Whoever asks for it has it at once, and waits; `prepare` makes
// it beforehand, a step at a time.
import type { Land } from '../land/types';

export interface Slow<T> {
  of(land: Land): T;
  /** Does one step more of it. */
  step(land: Land): void;
  /** How many steps are left, or one or two fewer. */
  left(land: Land): number;
}
/**
 * `make` stops after each step, no more than `count` times. What it makes goes by the raster of heights, which every land has that differs in its works alone; `serves` says whether what
 * was made for those heights is what this land wants.
 */
export function slow<T>(count: (land: Land) => number, make: (land: Land) => Generator<undefined, T>, serves: (t: T, land: Land) => boolean = () => true): Slow<T> {
  const kept = new WeakMap<Float32Array, T>(), making = new WeakMap<Float32Array, { run: Generator<undefined, T>; done: number }>();
  const has = (land: Land): T | undefined => {
    const t = kept.get(land.height);
    return t !== undefined && serves(t, land) ? t : undefined;
  }, step = (land: Land): void => {
    if (has(land) !== undefined) return;
    let m = making.get(land.height);
    if (!m) making.set(land.height, (m = { run: make(land), done: 0 }));
    const r = m.run.next();
    m.done++;
    if (r.done) making.delete(land.height), kept.set(land.height, r.value);
  };
  return {
    step,
    of(land) {
      for (;;) {
        const t = has(land);
        if (t !== undefined) return t;
        step(land);
      }
    },
    left: (land) => (has(land) !== undefined ? 0 : Math.max(1, count(land) + 1 - (making.get(land.height)?.done ?? 0))),
  };
}
