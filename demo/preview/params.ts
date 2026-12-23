// How far a slider of a place's parameter goes, and by what steps.
import type { ParamDef, PlaceDef, V2 } from '../../src';

/** A good deal wider than what the seed draws from, and within what `plan` lets be pinned at that size. */
export function endsOf(d: ParamDef, place: PlaceDef, size: V2): [number, number, number] {
  const k = d.grows ? Math.min(50, Math.max(0.02, Math.min(...size) / place.size.usual)) ** d.grows : 1, [a, b] = [d.range![0] * k, d.range![1] * k], wide = b - a;
  const lo = Math.max(Math.min(d.pin?.[0] ?? d.range![0] / 2, a), a - wide), hi = Math.min(Math.max(d.pin?.[1] ?? d.range![1] * 2, b), b + wide * 1.5), by = d.whole ? 1 : wide > 60 ? 5 : wide > 12 ? 1 : wide > 3 ? 0.1 : 0.01, tidy = (v: number): number => Math.round(v * 1000) / 1000;
  return [tidy(Math.ceil(tidy(lo / by)) * by), tidy(Math.floor(tidy(hi / by)) * by), by];
}
