// Lands of `bones.ts` on a coarse raster, each made once to a file of tests, and what the tests of them ask.
import { shape, type Land } from '../../src/land';
import type { Model } from '../../src/model';
import { BONES } from './bones';


export const made = new Map<string, Land>();
/** On a raster half as fine as is usual, which is four times as quick. */
export const coarse = (m: Model): Model => ({ ...m, grid: { ...m.grid, cell: m.grid.cell * 2 } });
/** One of the lands by hand. */
export const model = (name: string, seed = 1): Model => (name === 'barchans' ? BONES[name](seed) : coarse(BONES[name](seed)));
export const bones = (name: string, seed = 1): Land => made.get(`${name}/${seed}`) ?? (made.set(`${name}/${seed}`, shape(model(name, seed))), made.get(`${name}/${seed}`)!);
export const levelOf = (l: Land, id: string): number => (id === 'sea' ? 0 : (l.lakes.find((q) => q.id === id)?.level ?? NaN));
export const near = (l: Land, x: number, z: number): number => Math.round((z + l.model.size[1] / 2) / l.cell) * l.nx + Math.round((x + l.model.size[0] / 2) / l.cell);
export const share = (l: Land, f: (k: number) => boolean): number => {
  let n = 0;
  for (let k = 0; k < l.height.length; k++) if (f(k)) n++;
  return n / l.height.length;
};
export const slopeAt = (l: Land, k: number): number => {
  const h = l.height;
  return Math.sqrt((h[k + 1] - h[k - 1]) ** 2 + (h[k + l.nx] - h[k - l.nx]) ** 2) / (2 * l.cell);
};
export const inner = (l: Land, k: number, by = 2): boolean => k % l.nx >= by && k % l.nx < l.nx - by && k >= by * l.nx && k < (l.nz - by) * l.nx;
export const WET = ['hills', 'valley', 'fjord', 'delta', 'lakeland'];
