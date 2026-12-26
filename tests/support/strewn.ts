// What the tests of what is strewn ask: things of some plots in a list, and three small lands.
import { idOf, shape, strew, type Land, type Layer, type Strewn, type V2 } from '../../src';
import { modelOf } from './cover';


export const plots = (_: Land, r = 3): V2[] => Array.from({ length: 4 * r * r }, (_, i) => [(i % (2 * r)) - r, Math.floor(i / (2 * r)) - r]);
export type One = { id: string; kind: string; x: number; y: number; z: number; scale: number; variant: number };
export const list = (s: Strewn): One[] => Array.from({ length: s.count }, (_, i) => ({ id: idOf(s, i), kind: s.kinds[s.kind[i]], x: s.at[i * 3], y: s.at[i * 3 + 1], z: s.at[i * 3 + 2], scale: s.scale[i], variant: s.variant[i] }));
export const all = (land: Land, layer: Layer, r = 3): One[] => plots(land, r).flatMap(([i, j]) => list(strew(land, layer, i, j)));
export const fresh = (land: Land): Land => shape(JSON.parse(JSON.stringify(land.model)));
export const areaOf = (r: readonly V2[]): number => Math.abs(r.reduce((s, [x, z], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * z, 0)) / 2;

export const wood = shape(modelOf({ warmth: 9, rain: 0.62 }, undefined, { biomes: ['woodland', 'riparian'] }));
/** A round island of one country: a shore all round it, whatever makes lakes and marshes elsewhere. */
export const isle = (biome: string, warmth: number, rain: number): Land => {
  const m = modelOf({ warmth, rain }, [{ kind: 'base', height: 6 }, { kind: 'rolls', height: 1.5, length: 160, crest: 0.1, rough: 0.2 }, { kind: 'coast', outline: Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * 6.2832) * 150, Math.sin((i / 24) * 6.2832) * 150] as V2), shore: 60, deep: 9, rough: 0.2 }], { biomes: [biome] }, { waters: { sea: true, rivers: 0, lakes: 0 } }), l = shape({ ...m, age: { water: 0, repose: 40, loose: 0, ice: 0 } });
  return { ...l, kind: l.kind.map(() => l.model.kinds.findIndex((k) => k.biome === biome)) };
};
export const fen = isle('marsh', 9, 0.8), meadow = isle('grassland', 9, 0.5);
