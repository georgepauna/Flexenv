// How far a slider of a place's parameter goes, and by what steps.
import { endsOf, type ParamDef, type PlaceDef, type V2 } from '../../src';

/** A good deal wider than what the seed draws from, and within what `plan` lets be pinned at that size. */
export function slideOf(d: ParamDef, name: string, place: PlaceDef, size: V2): [number, number, number] {
  const { drawn: [a, b], may } = endsOf(place, name, size)!, wide = b - a, lo = Math.max(may[0], a - wide), hi = Math.min(may[1], b + wide * 1.5);
  const by = d.whole ? 1 : wide > 60 ? 5 : wide > 12 ? 1 : wide > 3 ? 0.1 : 0.01, tidy = (v: number): number => Math.round(v * 1000) / 1000;
  return [tidy(Math.ceil(tidy(lo / by)) * by), tidy(Math.floor(tidy(hi / by)) * by), by];
}
