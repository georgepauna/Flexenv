// Water as a mesh of loose triangles, cut from the same net as the ground: a triangle at a level is where its tile of ground is, and turns into the
// next one with the distance as that does. Where the ground comes through it is its shore, which so is as angular as the ground.
import type { V2 } from '../geom';
import { coverAt } from '../land/cover';
import { heightAt, levelAt, waterAt } from '../land/sample';
import { DRY, type Land, type Tile } from '../land/types';
import { countryAt, landAt } from '../mesh/around';
import { aroundOf } from '../mesh/ground';
import { opens } from '../mesh/sheets';
import { hash2 } from '../rng';
import { treesOver } from '../scatter';
import { BLOCK, LIFT, Net, netSeed, SIDE } from './net';

/** How many ways round a point on water it is told how high what stands there is: the first along +x, the next a turn towards +z. */
export const WAYS = 8;
export interface WaterFacets {
  /** As `GroundFacets` has them. */
  at: Float32Array;
  to: Float32Array;
  grid: Uint8Array;
  /** Two a vertex: metres down to the bed, there and where it goes on the next level. And two: how it runs, m/s. */
  depth: Float32Array;
  flow: Float32Array;
  /** Four a vertex: whose it is (0 the sea's, 1 a lake's, 2 a river's, 3 dug), what its bed is of, by its place in `SURFACE_IDS`, and two numbers of its own. */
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
interface Face { wet: boolean; torn: boolean; level: number }
const tearsAt = (s: number): number => Math.max(1, 0.7 * s);
/** A stretch of a level's water: its net, how high it stands at each point (or `DRY`) and what is there, and which of its triangles are of it. */
interface Stretch { net: Net; y: number[]; points: There[]; faces: Face[] }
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
  const net = new Net(land, level, i0, j0, n), half = aroundOf(land), open = opens(land), M = (n + 1) * (n + 1), y = new Array<number>(M).fill(DRY), points: There[] = [], lent = new Array<There>(M).fill(NOT), faces: Face[] = [];
  for (let k = 0; k < M; k++) {
    points.push(waterOn(land, half, open, net.x[k], net.z[k]));
    if (points[k].level !== DRY) y[k] = points[k].level;
    else if (Math.abs(net.x[k]) <= half[0] && Math.abs(net.z[k]) <= half[1]) y[k] = levelAt(land, net.x[k], net.z[k]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) for (let t = 0; t < 2; t++) {
    const c = net.corners(i, j, t);
    // (a brook may run through one and miss its corners and its middle: the middles of its sides are asked too)
    let one = waterOn(land, half, open, (net.x[c[0]] + net.x[c[1]] + net.x[c[2]]) / 3, (net.z[c[0]] + net.z[c[1]] + net.z[c[2]]) / 3);
    for (let e = 0; e < 3 && one.level === DRY; e++) one = points[c[e]];
    for (let e = 0; e < 3 && one.level === DRY; e++) one = waterOn(land, half, open, (net.x[c[e]] + net.x[c[(e + 1) % 3]]) / 2, (net.z[c[e]] + net.z[c[(e + 1) % 3]]) / 2);
    faces.push({ wet: one.level !== DRY, torn: false, level: one.level });
    if (one.level !== DRY) for (const q of c) if (points[q].level === DRY && one.level > lent[q].level) lent[q] = one;
  }
  // (a corner on dry land has the water's level under it, so that the triangle goes on into the bank)
  for (let k = 0; k < M; k++) if (points[k].level === DRY) (points[k] = { ...lent[k], depth: lent[k].depth * (lent[k].whose === 0 ? 0 : 0.4) }), (y[k] = y[k] === DRY ? lent[k].level : y[k]);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++) for (let t = 0; t < 2; t++, k++) {
    let low = Infinity, high = -Infinity;
    for (const q of net.corners(i, j, t)) if (y[q] !== DRY) (low = Math.min(low, y[q])), (high = Math.max(high, y[q]));
    faces[k].torn = high - low > tearsAt(net.s);
  }
  return { net, y, points, faces };
}
const H = 0.70710678, WAY: readonly V2[] = [[1, 0], [H, H], [0, 1], [-H, H], [-1, 0], [-H, -H], [0, -1], [H, -H]];

/** Nothing in it where there is no water. */
export function waterFacets(land: Land, tile: Tile): WaterFacets {
  const own = stretchOf(land, tile.level, tile.i * SIDE, tile.j * SIDE, SIDE), at: number[] = [], to: number[] = [], grid: number[] = [], depth: number[] = [], flow: number[] = [], kind: number[] = [], around: number[] = [], trees: number[] = [], index: number[] = [], blocks: number[] = [];
  const x0 = tile.i * SIDE * own.net.s, z0 = tile.j * SIDE * own.net.s;
  let low = Infinity, high = -Infinity;
  const made = (): WaterFacets => ({ at: Float32Array.from(at), to: Float32Array.from(to), grid: Uint8Array.from(grid), depth: Float32Array.from(depth), flow: Float32Array.from(flow), kind: Uint8Array.from(kind), around: Uint8Array.from(around), trees: Uint8Array.from(trees), index: Uint16Array.from(index), blocks, low: at.length ? low : 0, high: at.length ? high : 0 });
  if (!own.faces.some((f) => f.wet)) return made();
  const up = stretchOf(land, tile.level + 1, (tile.i * SIDE) / 2, (tile.j * SIDE) / 2, SIDE / 2), { net } = own, over = up.net, m = SIDE + 1, half = aroundOf(land), tones = netSeed(land, 'facet water', tile.level), has = new Int32Array(m * m).fill(-1);
  const highAt = (x: number, z: number): V2 => { if (Math.abs(x) > half[0] || Math.abs(z) > half[1]) return [countryAt(land, x, z), 0]; const t = treesOver(land, x, z); return [heightAt(land, x, z), t[0] > 0.2 ? t[1] : 0]; };
  // points come as triangles ask for them: most tiles are not all water
  const put = (k: number, f?: Face, g?: Face): number => {
    const i = k % m, j = (k / m) | 0, [p, q] = net.between(over, i, j), here = own.points[k], x = net.x[k], z = net.z[k], y0 = up.y[p], y1 = up.y[q], y = f?.torn ? f.level : own.y[k], on = g?.torn ? (g.level === DRY ? y : g.level) : y0 !== DRY && y1 !== DRY ? (y0 + y1) / 2 + (p === q ? 0 : LIFT * net.s) : y0 !== DRY ? y0 : y1 !== DRY ? y1 : y;
    at.push(x - x0, y, z - z0), to.push((over.x[p] + over.x[q]) / 2 - x0, on, (over.z[p] + over.z[q]) / 2 - z0), grid.push(i, j);
    (low = Math.min(low, y, on)), (high = Math.max(high, y, on));
    depth.push(here.depth, (up.points[p].depth + up.points[q].depth) / 2), flow.push(here.flow[0], here.flow[1]);
    const h = hash2(tones, net.i0 + i, net.j0 + j);
    kind.push(here.whose, coverAt(landAt(land, x, z), x, z, { wide: net.s }).ids[0], h & 255, (h >>> 8) & 255);
    // what stands round it, for what it mirrors
    let wood = 0, all = 0;
    for (const [wx, wz] of WAY) {
      let most = 0, tree = 0;
      for (let d = Math.max(3, net.s); d < 420; d *= 1.8) {
        const s = highAt(x + wx * d, z + wz * d), bare = (s[0] - y) / d, tall = s[1] > 0 && s[0] > y ? (s[0] + s[1] * 0.85 - y) / d : bare;
        if (tall > most) (most = tall), (tree = tall > bare ? (tall - Math.max(0, bare)) / tall : 0);
      }
      around.push(byte(most / (1 + most))), (wood += tree * most), (all += most);
    }
    trees.push(byte(all > 0 ? wood / all : 0));
    return trees.length - 1;
  };
  const B = SIDE / BLOCK;
  for (let z = 0; z < B * B; z++) {
    const bi = (z & 1) | ((z >> 1) & 2), bj = ((z >> 1) & 1) | ((z >> 2) & 2);
    blocks.push(index.length);
    for (let j = bj * BLOCK; j < (bj + 1) * BLOCK; j++) for (let i = bi * BLOCK; i < (bi + 1) * BLOCK; i++) for (let t = 0; t < 2; t++) {
      const f = own.faces[(j * SIDE + i) * 2 + t];
      if (!f.wet) continue;
      const g = up.faces[net.over(over, i, j, t)];
      for (const k of net.corners(i, j, t)) index.push(f.torn || g.torn ? put(k, f, g) : has[k] < 0 ? (has[k] = put(k)) : has[k]);
    }
  }
  blocks.push(index.length);
  return made();
}
