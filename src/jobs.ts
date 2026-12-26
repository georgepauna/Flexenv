// The slow work of drawing a place, as jobs: plain data in, plain data out, so that a job is done here between frames or
// away in a worker and nobody who asks can tell. Nothing that draws calls the makers of meshes itself.
import { plantMesh } from './flora';
import type { Land, Tile } from './land';
import type { Look } from './look';
import { strewAround } from './mesh/around';
import { countryTile, rimMesh } from './mesh/country';
import { waterMesh } from './mesh/ground';
import { sheetsOf, type Sheets } from './mesh/sheets';
import { groundTile, type GroundTile } from './mesh/tile';
import type { Mesh } from './mesh/types';
import type { Layer } from './model';
import { ownOf } from './own';
import { rockMesh } from './rocks';
import type { Strewn } from './scatter';
import { leafMips, leafPicture, surfaceMaps, type LeafPicture, type MapOptions, type SurfaceMaps } from './surface';

export interface Jobs {
  /** A tile of ground ready to be drawn; `wood`: with what paints a far wood on it; `past`: one of those that go on over the edge of the place (`aroundOf`). */
  ground: { ask: { tile: Tile; wood?: boolean; past?: boolean }; gives: GroundTile };
  /** A tile of the country past the edge, or with `past` from where those end, and the sides of a place that has none round it. */
  country: { ask: { tile: Tile; past?: boolean }; gives: GroundTile | null };
  rim: { ask: Record<string, never>; gives: Mesh };
  water: { ask: { tile: Tile }; gives: Mesh | null };
  /** The same as it is drawn, with the sea past the edge of the place, and also for tiles under the land's own lattice (`level` -1, -2). */
  sheets: { ask: { tile: Tile }; gives: Sheets };
  /** What stands in a plot, of one layer or of several at once, in the place and in the country round it. */
  strew: { ask: { layer: Layer; px: number; pz: number }; gives: Strewn };
  strewn: { ask: { layers: Layer[]; px: number; pz: number }; gives: Strewn[] };
  plant: { ask: { species: string; variant: number; lod: 0 | 1 | 2; look: Look }; gives: Mesh };
  rock: { ask: { form: string; variant: number; stone: string; /** What it bears, if anything. */ ore?: string; lod: 0 | 1 | 2; look: Look }; gives: Mesh };
  /** The pictures of a surface, and those of a leaf from its full size down to one pixel. */
  surface: { ask: { id: string } & MapOptions; gives: SurfaceMaps };
  leaf: { ask: { shape: string } & MapOptions; gives: LeafPicture[] };
}
export type JobKind = keyof Jobs;
const DOES: { [J in JobKind]: (land: Land, q: Jobs[J]['ask']) => Jobs[J]['gives'] } = {
  ground: (land, { tile, ...o }) => groundTile(land, tile, o),
  country: (land, q) => countryTile(land, q.tile, q.past),
  rim: (land) => rimMesh(land),
  water: (land, q) => waterMesh(land, q.tile),
  sheets: (land, q) => sheetsOf(land, q.tile),
  strew: (land, q) => strewAround(land, q.layer, q.px, q.pz),
  strewn: (land, q) => q.layers.map((l) => strewAround(land, l, q.px, q.pz)),
  plant: (_, q) => plantMesh(q.species, q.variant, { look: q.look, lod: q.lod }),
  rock: (_, q) => rockMesh(q.form, q.variant, q.stone, { look: q.look, lod: q.lod, ore: q.ore }),
  surface: (_, { id, ...o }) => surfaceMaps(id, o),
  leaf: (_, { shape, ...o }) => leafMips(leafPicture(shape, o)),
};
/** Jobs whose answer goes by the land; and those that give what is kept to be given again, so that it must be copied before it is sent away. */
const OF_LAND = new Set<JobKind>(['ground', 'country', 'rim', 'water', 'sheets', 'strew', 'strewn']);
export const KEPT = new Set<JobKind>(['sheets', 'strew', 'strewn']);
export const goesByLand = (kind: JobKind): boolean => OF_LAND.has(kind);
/** Whether a job is done by what a project brought itself, which only the thread it was brought to knows. */
export function isOwn(kind: JobKind, ask: Jobs[JobKind]['ask']): boolean {
  const q = ask as Partial<{ id: string; shape: string; species: string; form: string }>;
  return !!(kind === 'surface' ? ownOf('surfaces', q.id!) : kind === 'leaf' ? ownOf('leaves', q.shape!) : kind === 'plant' ? ownOf('plants', q.species!) : kind === 'rock' ? ownOf('rocks', q.form!) : undefined);
}
export const doJob = <K extends JobKind>(land: Land, kind: K, ask: Jobs[K]['ask']): Jobs[K]['gives'] => DOES[kind](land, ask);
