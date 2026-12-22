// Lands said by hand for the tests of what lies and grows on them.
import { hash2, roll2 } from '../../src/rng';
import { plan, type Climate, type Country, type Form, type Land, type Model, type Use, type V2, type Waters } from '../../src';

/** A small model with bones, weather and water of one's own. */
export function modelOf(climate: Partial<Climate>, forms?: Form[], country?: Country, more: { use?: Use; size?: number; waters?: Partial<Waters>; seed?: number } = {}): Model {
  const { model } = plan({ place: 'hills', seed: more.seed ?? 11, size: more.size ?? 512, climate: { swing: 9, latitude: 48, ...climate }, country });
  return { ...model, ...(forms ? { forms } : {}), waters: { ...model.waters, ...more.waters }, ...(more.use ? { use: more.use } : {}) };
}
/** Places thrown over a land, the same each time. */
export const spots = (land: Land, n: number): V2[] => Array.from({ length: n }, (_, i) => [(roll2(hash2(1, i, 0), i, 1) - 0.5) * (land.model.size[0] - 4), (roll2(hash2(2, i, 0), i, 2) - 0.5) * (land.model.size[1] - 4)]);
