// Loose stone and ice: what there is, how much room one takes, and its shape in a look.
import type { Mesh } from '../mesh/types';
import { ownOf } from '../own';
import { bonesOf, ROCKS } from './forms';
import { meshOf } from './mesh';
import type { Rock, RockForm, RockMesh, RockOptions } from './types';

export * from './types';
export { rockForm, ROCKS } from './forms';
export { ORES, type Ore } from './ore';
const kept = new Map<string, Rock>(), own = new Map<string, RockMesh>();
/** What a rock takes up, whatever it is of and however it is drawn. Kept and given again: not to be written in. */
export function rockOf(form: string, variant: number): Rock {
  const key = `${form}/${variant}`;
  if (!kept.has(key)) {
    const { size, solids, tops } = bonesOf(form, variant);
    kept.set(key, { form, variant, size, solids, tops });
  }
  return kept.get(key)!;
}
export const rockMesh = (form: string, variant: number, stone: string, o: RockOptions): Mesh => ownOf('rocks', form)?.(variant, stone, { lod: 0, ...o }) ?? (own.get(form) ?? meshOf)(form, variant, stone, o);
/** Adds a form: shaped as the one it is `like` (a boulder, if it does not say), or by a maker of the project's own, which must fill the size `rockOf` gives. */
export function registerRock(f: RockForm, mesh?: RockMesh): void {
  if (ROCKS.some((x) => x.id === f.id)) throw new Error(`the form of rock "${f.id}" is registered twice`);
  ROCKS.push(f);
  if (mesh) own.set(f.id, mesh);
}
