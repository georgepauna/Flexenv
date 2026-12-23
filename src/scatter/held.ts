// What was strewn, kept: by the land it was asked of, and by the wild land's heights, which every land has that differs from it in
// works alone, so that a house laid while a game runs costs only the plots it stands in.
import type { V2 } from '../geom';
import type { Laid, Land } from '../land/types';
import type { Layer, Use } from '../model';
import type { Strewn } from './types';
import { builtBy, goneIn } from './works';

export const LAYERS: Layer[] = ['trees', 'under', 'rocks', 'stones', 'small', 'grass'];
/** What was strewn in a plot, and what had been built near it and was gone from it then. */
export interface Held {
  laid: Laid[];
  gone: readonly V2[];
  use: Use | undefined;
  s: Strewn;
}
type Lists<T> = Map<number, T>[];
const plots = new WeakMap<Land, Lists<Strewn>>(), held = new WeakMap<Float32Array, Lists<Held>>(), none = <T>(): Lists<T> => LAYERS.map(() => new Map());
export const plotKey = (px: number, pz: number): number => (px + 32768) * 65536 + pz + 32768;
/** The plots that are kept, a list to each layer: of this very land, and of all that differ from it in works. */
export function listsIn(land: Land): { all: Lists<Strewn>; old: Lists<Held> } {
  let all = plots.get(land), old = held.get(land.height);
  if (!all) plots.set(land, (all = none()));
  if (!old) held.set(land.height, (old = none()));
  return { all, old };
}
export const isSame = (o: Held, land: Land, laid: readonly Laid[], gone: readonly V2[]): boolean => o.use === land.model.use && o.laid.length === laid.length && o.laid.every((w, i) => w === laid[i]) && o.gone.length === gone.length && o.gone.every((g, i) => g[0] === gone[i][0] && g[1] === gone[i][1]);
/** What was strewn in a plot of the land, or of another that differs in nothing there, if it is still kept. */
export function strewnIn(land: Land, layer: Layer, px: number, pz: number): Strewn | null {
  const l = LAYERS.indexOf(layer), k = plotKey(px, pz), { all, old } = listsIn(land), o = old[l].get(k);
  return all[l].get(k) ?? (o && isSame(o, land, builtBy(land, px, pz), goneIn(land, layer, px, pz)) ? o.s : null);
}
