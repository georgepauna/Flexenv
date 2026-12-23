// What was done to the ground, as what is strewn and what the ground is covered with meet it: found by buckets, so that a
// town of a thousand works costs a tree in a wood nothing. Works only ever take things away; where a wood stood it goes
// on standing round them, tree for tree.
import { alongLine, boxOf, grown, meets, offRing, type MPoly, type Rect, type V2 } from '../geom';
import type { Laid, Land } from '../land/types';
import { plantOf, speciesOf } from '../flora';
import type { Layer, Model, Thing } from '../model';
import { ROCKS, rockOf } from '../rocks';
import { SOWN, TUFTS } from './habits';
import { PLOT } from './types';

/** A work, or a stretch of a long one, or one thing of those that were put. */
export interface Part {
  laid: Laid;
  /** Of a way or a channel: this stretch of its line, and the number of the point of the whole that it begins at. */
  line?: V2[];
  first?: number;
  box: Rect;
  thing?: Thing;
  /** How far round a thing nothing else stands. */
  room?: number;
}
export interface Put {
  thing: Thing;
  layer: Layer;
}
interface Index {
  parts: Map<number, Part[]>;
  /** What was put, by the plot it stands in and by name. */
  puts: Map<number, Put[]>;
  named: Map<string, Put>;
}
const BUCKET = 32;
/** The farthest from a work that anything keeps: half of the widest crown there is, and a little. */
const REACH = 14;
const keyOf = (i: number, j: number): number => (i + 32768) * 65536 + j + 32768;
const partsOf = new WeakMap<Laid, Part[]>(), kept = new WeakMap<Laid[], Index>();

/** Which layer a species or a form of rock belongs to. */
const layerOf = (kind: string): Layer => ROCKS.find((r) => r.id === kind)?.layer ?? speciesOf(kind).layer;
const cut = (laid: Laid): Part[] => {
  const w = laid.work;
  if (w.kind === 'put') return w.things.map((thing) => {
    const rock = ROCKS.some((r) => r.id === thing.kind) ? rockOf(thing.kind, thing.variant ?? 0) : null, s = thing.scale ?? 1, room = s * (rock ? Math.max(rock.size[0], rock.size[2]) / 2 : Math.max(plantOf(thing.kind, thing.variant ?? 0).trunk, plantOf(thing.kind, thing.variant ?? 0).crown * 0.6));
    return { laid, thing, room, box: [thing.at[0] - room, thing.at[1] - room, thing.at[0] + room, thing.at[1] + room] };
  });
  if (w.kind !== 'way' && w.kind !== 'channel') return [{ laid, box: laid.box }];
  const line = laid.line ?? w.line, out: Part[] = [], half = w.width / 2 + (w.kind === 'channel' ? w.sides : 0), all = w.kind === 'way' && w.loop && laid.line === undefined ? [...line, line[0]] : line;
  for (let i = 0; i + 1 < all.length; i += 12) {
    const piece = all.slice(i, i + 13);
    out.push({ laid, line: piece, first: i, box: grown(boxOf(piece), half) });
  }
  return out;
};
function indexOf(land: Land): Index {
  let x = kept.get(land.laid);
  if (x) return x;
  x = { parts: new Map(), puts: new Map(), named: new Map() };
  for (const laid of land.laid) {
    let parts = partsOf.get(laid);
    if (!parts) partsOf.set(laid, (parts = cut(laid)));
    for (const p of parts) {
      if (!Number.isFinite(p.box[0])) continue;
      for (let i = Math.floor((p.box[0] - REACH) / BUCKET); i <= Math.floor((p.box[2] + REACH) / BUCKET); i++) for (let j = Math.floor((p.box[1] - REACH) / BUCKET); j <= Math.floor((p.box[3] + REACH) / BUCKET); j++) {
        const k = keyOf(i, j), l = x.parts.get(k);
        l ? l.push(p) : x.parts.set(k, [p]);
      }
      if (!p.thing) continue;
      const put = { thing: p.thing, layer: layerOf(p.thing.kind) }, k = keyOf(Math.floor(p.thing.at[0] / PLOT), Math.floor(p.thing.at[1] / PLOT)), l = x.puts.get(k);
      l ? l.push(put) : x.puts.set(k, [put]), x.named.set(p.thing.id, put);
    }
  }
  kept.set(land.laid, x);
  return x;
}
const NOTHING: readonly never[] = [];
/** The works, in their order, that a place could be on or near; the stretches of one way follow one another. */
export const partsAt = (land: Land, x: number, z: number): readonly Part[] => (land.laid.length ? (indexOf(land).parts.get(keyOf(Math.floor(x / BUCKET), Math.floor(z / BUCKET))) ?? NOTHING) : NOTHING);
export const putsIn = (land: Land, px: number, pz: number): readonly Put[] => (land.laid.length ? (indexOf(land).puts.get(keyOf(px, pz)) ?? NOTHING) : NOTHING);
export const putBy = (land: Land, id: string): Put | undefined => (land.laid.length ? indexOf(land).named.get(id) : undefined);

/** How far outside the nearest edge of it a place is; below 0 inside. */
export const offMPoly = (m: MPoly, x: number, z: number): number => {
  let best = Infinity;
  for (const [outer, ...holes] of m) {
    let d = offRing(outer, x, z);
    for (const h of holes) d = Math.max(d, -offRing(h, x, z));
    best = Math.min(best, d);
  }
  return best;
};
const beyond = (b: Rect, x: number, z: number, by: number): boolean => x < b[0] - by || x > b[2] + by || z < b[1] - by || z > b[3] + by;
/**
 * Whether a work keeps something of a layer from standing at a place. `foot` is how wide it is on the ground from its middle,
 * `crown` how wide above: a tree keeps its trunk a metre and half its crown off what was built.
 */
export function barred(land: Land, layer: Layer, x: number, z: number, foot: number, crown: number): boolean {
  const list = partsAt(land, x, z);
  if (!list.length) return false;
  const low = layer === 'grass' || layer === 'small', clear = low ? 0.05 : Math.max(foot + (layer === 'trees' ? 1 : 0.4), crown / 2), boards = layer === 'under' ? Math.max(clear, crown + 0.5) : clear;
  for (const p of list) {
    const w = p.laid.work;
    if (w.kind === 'clear') {
      if ((!w.layers || w.layers.includes(layer)) && !beyond(p.box, x, z, 0.01) && offMPoly(w.outline, x, z) <= (w.margin ?? 0)) return true;
      continue;
    }
    if (beyond(p.box, x, z, p.laid.gaps ? boards : clear)) continue;
    switch (w.kind) {
      case 'level':
        // (turf goes on over ground that was made level; what is laid or built on it says for itself)
        if (!low && offRing(w.outline, x, z) - (w.margin ?? 0) < clear) return true;
        break;
      case 'way':
        if (!(low && TUFTS[w.surface]?.much === 1)) {
          const { far, at } = alongLine(p.line!, x, z), i = p.first! + at;
          // (what leans in over a road would come up through the boards of a bridge)
          if (far - w.width / 2 < (p.laid.gaps?.some(([a, b]) => i >= a && i < b) ? boards : clear)) return true;
        }
        break;
      case 'channel':
        // (its sides are cut as well: grass goes down them, trees do not stand on them)
        if (alongLine(p.line!, x, z).far - w.width / 2 - (low ? 0 : w.sides * 0.7) < clear) return true;
        break;
      case 'pit':
      case 'cover':
        if (offRing(w.outline, x, z) < clear) return true;
        break;
      case 'pool':
        if (offRing(w.outline, x, z) < clear + (low ? 0 : 0.3)) return true;
        break;
      case 'lay': {
        const grows = (TUFTS[w.surface]?.much ?? 0) >= 0.3, off = low ? 0 : foot + 0.3;
        if ((!grows || (SOWN.has(w.surface) && layer !== 'grass')) && offMPoly(w.outline, x, z) < off) return true;
        break;
      }
      case 'put': {
        const t = p.thing!, dx = t.at[0] - x, dz = t.at[1] - z, r = low ? p.room! * 0.6 : layer === 'trees' ? p.room! + crown * 0.6 : p.room! + foot;
        if ((!low || layerOf(t.kind) === 'rocks') && dx * dx + dz * dz < r * r) return true;
      }
    }
  }
  return false;
}

/** Nothing that is strewn asks farther than this whether something was built there, metres. */
const HEED = 24;
const reached = new WeakMap<Laid, Rect[]>();
/** Where a work changes the ground: a long one stretch by stretch. */
function reachOf(laid: Laid): Rect[] {
  let l = reached.get(laid);
  if (l) return l;
  const { line, reaches, work: w } = laid;
  if (w.kind !== 'way' || !line || !reaches) l = [laid.box];
  else {
    l = [];
    for (let i = 0; i + 1 < line.length; i += 24) l.push(grown(boxOf(line.slice(i, i + 25)), w.width / 2 + 4 + Math.max(...reaches.slice(i, i + 25))));
  }
  reached.set(laid, l);
  return l;
}
/** What was built where it could make a difference to what stands in a plot. */
export function builtBy(land: Land, px: number, pz: number): Laid[] {
  const box: Rect = [px * PLOT - HEED, pz * PLOT - HEED, (px + 1) * PLOT + HEED, (pz + 1) * PLOT + HEED];
  return land.laid.filter((l) => reachOf(l).some((b) => meets(b, box)));
}
/** What one of two lists of works has and the other has not; null where those of both do not stand in the same order. */
export function otherThan(a: readonly Laid[], b: readonly Laid[]): Laid[] | null {
  const had = new Set(a), has = new Set(b), stay = a.filter((l) => has.has(l));
  return b.filter((l) => had.has(l)).every((l, i) => l === stay[i]) ? [...b.filter((l) => !had.has(l)), ...a.filter((l) => !has.has(l))] : null;
}
/** Whether anything within `by` metres of a place could be other than it was without these works. */
export const nearAny = (works: readonly Laid[], x: number, z: number, by: number): boolean => works.some((l) => reachOf(l).some((b) => !beyond(b, x, z, by)));

type Gone = Model['gone'];
const LAYER_AT: Record<Layer, number> = { trees: 0, under: 1, rocks: 2, stones: 3, small: 4, grass: 5 };
const goneBy = new WeakMap<Gone, Map<number, V2[]>>();
/** The list asked about last, by plot and layer: one that only goes on from it, as when tree after tree is felled, takes over all but the plots of what is new. */
let last: { gone: Gone; by: Map<number, V2[]> } | null = null;
/** The places in a plot from which something of a layer was taken away. */
export function goneIn({ model: { gone } }: Land, layer: Layer, px: number, pz: number): readonly V2[] {
  if (!gone.length) return NOTHING;
  let by = goneBy.get(gone);
  if (!by) {
    const on = last && last.gone.length <= gone.length && last.gone.every((g, i) => g === gone[i]) ? last : null, fresh = new Set<number>();
    by = new Map(on?.by);
    for (let i = on?.gone.length ?? 0; i < gone.length; i++) {
      const { layer: of, at } = gone[i], k = keyOf(Math.floor(at[0] / PLOT), Math.floor(at[1] / PLOT)) * 8 + LAYER_AT[of], l = by.get(k);
      // (the lists of the one before are its own)
      if (l && fresh.has(k)) l.push(at);
      else by.set(k, l ? [...l, at] : [at]), fresh.add(k);
    }
    goneBy.set(gone, by), (last = { gone, by });
  }
  return by.get(keyOf(px, pz) * 8 + LAYER_AT[layer]) ?? NOTHING;
}
