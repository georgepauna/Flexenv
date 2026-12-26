// Water as big flat triangles, cut from the same net as the ground: a triangle at a level is where its tile of ground is, and turns into the
// next one with the distance as that does. Where the ground comes through it is its shore, which so is as angular as the ground.
import type { P3, V2 } from '../geom';
import { coverAt } from '../land/cover';
import { heightAt, levelAt, waterAt } from '../land/sample';
import { DRY, type Land, type Tile } from '../land/types';
import { countryAt, landAt } from '../mesh/around';
import { aroundOf } from '../mesh/ground';
import { opens } from '../mesh/sheets';
import { hash2 } from '../rng';
import { treesOver } from '../scatter';
import { BLOCK, Net, netSeed, SIDE } from './net';

/** How many ways round a triangle of water it is told how high what stands there is: the first along +x, the next a turn towards +z. */
export const WAYS = 8;
export interface WaterFacets {
  /** As `GroundFacets` has them. */
  at: Float32Array;
  to: Float32Array;
  grid: Uint8Array;
  mid: Float32Array;
  over: Float32Array;
  /** Two a vertex: metres down to the bed under the middle, of the triangle and of the next one. And two: how it runs, m/s. */
  depth: Float32Array;
  flow: Float32Array;
  /** Four a vertex: whose it is (0 the sea's, 1 a lake's, 2 a river's, 3 dug), how light and how warm it is beside others, and what its bed is of, by its place in `SURFACE_IDS`. */
  kind: Uint8Array;
  /** `WAYS` a vertex: how high land and trees stand over it that way, by the tangent `t` of it as t / (1 + t); and how much of that is trees, one for all. */
  around: Uint8Array;
  trees: Uint8Array;
  index: Uint16Array;
  blocks: number[];
  low: number;
  high: number;
}
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));

/** `torn`: its corners have water of two levels, as at a fall. It stands up between them in no picture, but lies at the `level` of its own middle. */
interface Face { wet: boolean; mid: P3; depth: number; flow: V2; whose: number; level: number; torn: boolean }
const tearsAt = (s: number): number => Math.max(1, 0.7 * s);
/** A stretch of a level's water: its net, how high it stands at each point (or `DRY`), and what each of its triangles is, where it is one. */
interface Stretch { net: Net; y: number[]; faces: Face[] }
interface There { level: number; depth: number; flow: V2; whose: number }
const NOT: There = { level: DRY, depth: 0, flow: [0, 0], whose: 0 }, WHOSE = { sea: 0, lake: 1, river: 2, pool: 3 } as const;
/** What water there is at a place, past the edge of the place too, where a sea goes on. */
function waterOn(land: Land, half: V2, open: boolean, x: number, z: number): There {
  if (Math.abs(x) > half[0] || Math.abs(z) > half[1]) {
    const y = open ? countryAt(land, x, z) : 1;
    return y < 0 ? { level: 0, depth: -y, flow: [0, 0], whose: 0 } : NOT;
  }
  const w = waterAt(land, x, z);
  return w ? { level: w.level, depth: w.depth, flow: w.flow, whose: WHOSE[w.kind] } : NOT;
}
function stretchOf(land: Land, level: number, i0: number, j0: number, n: number): Stretch {
  const net = new Net(land, level, i0, j0, n), half = aroundOf(land), open = opens(land), M = (n + 1) * (n + 1), y = new Array<number>(M).fill(DRY), lent = new Array<number>(M).fill(DRY), faces: Face[] = [], at: There[] = [];
  for (let k = 0; k < M; k++) {
    at.push(waterOn(land, half, open, net.x[k], net.z[k]));
    if (at[k].level !== DRY) y[k] = at[k].level;
    else if (Math.abs(net.x[k]) <= half[0] && Math.abs(net.z[k]) <= half[1]) y[k] = levelAt(land, net.x[k], net.z[k]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let t = 0; t < 2; t++) {
    const c = net.corners(i, j, t), mid: P3 = [(net.x[c[0]] + net.x[c[1]] + net.x[c[2]]) / 3, 0, (net.z[c[0]] + net.z[c[1]] + net.z[c[2]]) / 3];
    // (a brook may run through one and miss its corners and its middle: the middles of its sides are asked too)
    let one = waterOn(land, half, open, mid[0], mid[2]);
    const f: Face = { wet: false, mid, depth: one.level === DRY ? 0 : one.depth, flow: [0, 0], whose: 0, level: DRY, torn: false };
    faces.push(f);
    for (let e = 0; e < 3 && one.level === DRY; e++) one = at[c[e]];
    for (let e = 0; e < 3 && one.level === DRY; e++) one = waterOn(land, half, open, (net.x[c[e]] + net.x[c[(e + 1) % 3]]) / 2, (net.z[c[e]] + net.z[c[(e + 1) % 3]]) / 2);
    if (one.level === DRY) continue;
    (f.wet = true), (f.flow = one.flow), (f.whose = one.whose), (f.level = one.level);
    for (const q of c) if (y[q] === DRY) lent[q] = Math.max(lent[q], one.level);
  }
  // (a corner on dry land has the water's level under it, so that the triangle goes on into the bank)
  for (let k = 0; k < M; k++) if (y[k] === DRY) y[k] = lent[k];
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) for (let t = 0; t < 2; t++, k++) {
    const l = net.corners(i, j, t).map((q) => y[q]), wet = l.filter((v) => v !== DRY), f = faces[k];
    f.torn = wet.length > 1 && Math.max(...wet) - Math.min(...wet) > tearsAt(net.s);
    if (f.wet) f.mid[1] = f.torn ? f.level : (l[0] + l[1] + l[2]) / 3;
  }
  return { net, y, faces };
}
const H = 0.70710678, WAY: readonly V2[] = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];

/** Nothing in it where there is no water. */
export function waterFacets(land: Land, tile: Tile): WaterFacets {
  const own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE), at: number[] = [], to: number[] = [], grid: number[] = [], index: number[] = [], blocks: number[] = [], said: { a: number; f: Face; g: Face; h: number; bed: number; around: number[]; trees: number }[] = [];
  const x0 = tile.i * SIDE * own.net.s, z0 = tile.j * SIDE * own.net.s;
  let low = Infinity, high = -Infinity;
  const made = (): WaterFacets => {
    const n = at.length / 3, o: WaterFacets = { at: Float32Array.from(at), to: Float32Array.from(to), grid: Uint8Array.from(grid), mid: new Float32Array(n * 3), over: new Float32Array(n * 3), depth: new Float32Array(n * 2), flow: new Float32Array(n * 2), kind: new Uint8Array(n * 4), around: new Uint8Array(n * WAYS), trees: new Uint8Array(n), index: Uint16Array.from(index), blocks, low: n ? low : 0, high: n ? high : 0 };
    for (const { a, f, g, h, bed, around, trees } of said) {
      const on = g.wet ? g.mid : f.mid;
      for (let q = 0; q < 3; q++) (o.mid[a * 3 + q] = f.mid[q] - (q === 0 ? x0 : q === 2 ? z0 : 0)), (o.over[a * 3 + q] = on[q] - (q === 0 ? x0 : q === 2 ? z0 : 0));
      o.depth.set([f.depth, g.wet ? g.depth : f.depth], a * 2), o.flow.set(f.flow, a * 2), o.kind.set([f.whose, h & 255, (h >>> 8) & 255, bed], a * 4), o.around.set(around, a * WAYS), (o.trees[a] = trees);
    }
    return o;
  };
  if (!own.faces.some((f) => f.wet)) return made();
  const up = stretchOf(land, tile.level + 1, (tile.i * SIDE) / 2, (tile.j * SIDE) / 2, SIDE / 2), { net } = own, over = up.net, m = SIDE + 1, half = aroundOf(land), has = new Int32Array(m * m).fill(-1), taken: number[] = [];
  // points come as triangles ask for them: most tiles are not all water
  const put = (k: number, f?: Face, g?: Face): number => {
    const [p, q] = net.between(over, k % m, (k / m) | 0), y0 = up.y[p], y1 = up.y[q], y = f?.torn ? f.level : own.y[k], on = g?.torn ? (g.level === DRY ? y : g.level) : y0 !== DRY && y1 !== DRY ? (y0 + y1) / 2 : y0 !== DRY ? y0 : y1 !== DRY ? y1 : y;
    at.push(net.x[k] - x0, y, net.z[k] - z0), to.push((over.x[p] + over.x[q]) / 2 - x0, on, (over.z[p] + over.z[q]) / 2 - z0), grid.push(k % m, (k / m) | 0), taken.push(0);
    (low = Math.min(low, y, on)), (high = Math.max(high, y, on));
    return taken.length - 1;
  };
  const highAt = (x: number, z: number): V2 => { if (Math.abs(x) > half[0] || Math.abs(z) > half[1]) return [countryAt(land, x, z), 0]; const t = treesOver(land, x, z); return [heightAt(land, x, z), t[0] > 0.2 ? t[1] : 0]; };
  const tones = netSeed(land, 'facet water', tile.level), B = SIDE / BLOCK;
  for (let z = 0; z < B * B; z++) {
    const bi = (z & 1) | ((z >> 1) & 2), bj = ((z >> 1) & 1) | ((z >> 2) & 2);
    blocks.push(index.length);
    for (let j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (let t = 0; t < 2; t++) {
      const f = own.faces[(j * SIDE + i) * 2 + t];
      if (!f.wet) continue;
      const c = net.corners(i, j, t), g = up.faces[net.over(over, i, j, t)], torn = f.torn || g.torn, v = c.map((k) => (torn ? put(k, f, g) : has[k] < 0 ? (has[k] = put(k)) : has[k]));
      let e = 0;
      while (e < 3 && taken[v[e]]) e++;
      if (e === 3) (e = 0), (v[0] = put(c[0]));
      const a = v[e], [x, y, w] = f.mid, around: number[] = [];
      taken[a] = 1;
      // what stands round it, for what it mirrors
      let wood = 0, all = 0;
      for (const [wx, wz] of WAY) {
        let most = 0, tree = 0;
        for (let d = Math.max(3, net.s); d < 420; d *= 1.8) {
          const s = highAt(x + wx * d, w + wz * d), bare = (s[0] - y) / d, tall = s[1] > 0 && s[0] > y ? (s[0] + s[1] * 0.85 - y) / d : bare;
          if (tall > most) (most = tall), (tree = tall > bare ? (tall - Math.max(0, bare)) / tall : 0);
        }
        around.push(byte(most / (1 + most))), (wood += tree * most), (all += most);
      }
      said.push({ a, f, g, h: hash2(tones, (net.i0 + i) * 2 + t, net.j0 + j), bed: coverAt(landAt(land, x, w), x, w, { wide: net.s }).ids[0], around, trees: byte(all > 0 ? wood / all : 0) });
      index.push(a, v[(e + 1) % 3], v[(e + 2) % 3]);
    }
  }
  blocks.push(index.length);
  return made();
}
