// Plants: what there is, how much room one takes, and its shape in a look.
import type { Mesh } from '../mesh/types';
import { ownOf } from '../own';
import { ball, unwritten } from './placeholder';
import { GROWERS, SPECIES } from './registry';
import type { Grower, Plant, PlantOptions, Species } from './types';
import './trees';
import './low';
import './ground';

export * from './types';
export * from './registry';
export const speciesOf = (id: string): Species => SPECIES.find((x) => x.id === id) ?? unwritten(id);
const growerOf = (s: Species): Grower => GROWERS[s.form] ?? ball;
const kept = new Map<string, Plant>();
/** What one takes up, whatever the look: the same object each time it is asked for. */
export function plantOf(species: string, variant: number): Plant {
  const k = `${species}/${variant}`;
  let p = kept.get(k);
  if (!p) kept.set(k, (p = growerOf(speciesOf(species)).plant(speciesOf(species), variant)));
  return p;
}
export function plantMesh(species: string, variant: number, o: PlantOptions): Mesh {
  const s = speciesOf(species), q = { lod: 0 as const, shade: false, ...o };
  return ownOf('plants', species)?.(variant, q) ?? growerOf(s).mesh(s, variant, q);
}
