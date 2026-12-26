// Plants and rocks as big flat triangles: what `flora` and `rocks` make for a look of shards, told by the triangle, and a shape of a few triangles for whoever is far off.
import { HAZE } from '../flora/trees';
import { STALK } from '../flora/trees/crown';
import { linearOf } from '../flora/trees/wood';
import type { P3 } from '../geom';
import type { Land } from '../land/types';
import { clamp, cos, lerp, sin, TAU } from '../maths';
import { landAt } from '../mesh/around';
import { cross, unit } from '../mesh/build';
import type { Buffers, Mesh, Paint } from '../mesh/types';
import { roll2 } from '../rng';
import { PLOT, treesOver, type Strewn } from '../scatter';
import { ownCorners } from './net';

/** The least of a thing there is: level 3 is of some twenty triangles, whatever it is. */
export const LEAST = 3;
/** Metres that 255 stands for in how far a bough is moved. */
export const SWAYS = 2;
export interface ThingFacets {
  /** Three a vertex, metres from its foot; and the way from there to the middle of the triangle whose first corner it is. What follows but for `sway` is of that triangle too. */
  at: Float32Array;
  mid: Float32Array;
  /** Three a vertex: how far wind moves its bough (255: `SWAYS` metres) and its leaf (255: a quarter of a metre), and when. */
  sway: Uint8Array;
  /** Three a vertex, in 16 bits: the way it faces. */
  normal: Int16Array;
  /** Four a vertex: a tint, 128 for as it is; and which of the paints. */
  tint: Uint8Array;
  index: Uint16Array;
  /** Twenty a paint: four times the colour of a season, spring first, and how much of it is there then; what it varies towards beside that; and what it is: 0 dull, 1 a leaf, which light comes through, 2 aglow, 3 ice or glass. */
  paints: number[];
  /** How far it reaches from its upright, and how high it stands. */
  wide: number;
  high: number;
}
const byte = (v: number): number => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), short = (v: number): number => Math.round(clamp(v, -1, 1) * 32767);

/** Numbers to a paint; and what a corner of wood has among leaves, as it is kept. */
const MANY = 20, AT_STALK = STALK.map(Math.fround);
function paintInto(to: number[], p: Paint): void {
  for (let s = 0; s < 4; s++) {
    // (a season without leaves is given the colour they had last or will have next, so that none turns black as it goes)
    let c = p.color;
    const t = p.turns, had = t && [0, 3, 1, 2].map((k) => t[(s + k) % 4]).find((v) => v !== null);
    if (had) c = had;
    // (a haze of twigs is half of it air)
    to.push(...linearOf(c), t && t[s] === null ? 0 : t && t[s] === HAZE ? 0.5 : 1);
  }
  const own = linearOf(p.color), other = p.varies ? linearOf(p.varies) : own;
  // (how much lighter another one is goes for every season; how much greener only so far, or heather, that is told by its flowers, would be green in spring as nothing is)
  const light = (c: readonly number[]): number => Math.max(c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1, 1e-3), by = light(other) / light(own);
  for (let e = 0; e < 3; e++) to.push(clamp(other[e] / Math.max(own[e], 1e-3), by * 0.78, by * 1.28));
  to.push(p.kind === 'leaf' ? 1 : p.kind === 'glow' ? 2 : p.kind === 'ice' || p.kind === 'glass' ? 3 : 0);
}
interface Face { way: P3; tint: P3; paint: number }
/** Triangles as they come, before each has a corner of its own. */
interface Heap { at: number[]; sway: number[]; index: number[]; faces: Face[] }
const heap = (): Heap => ({ at: [], sway: [], index: [], faces: [] });
function told(h: Heap, paints: number[]): ThingFacets {
  // (as they are kept, so that what is reckoned from them is the same in every language)
  const from = Float32Array.from(h.at), moves = Float32Array.from(h.sway), own = ownCorners(from.length / 3, h.index), n = own.from.length, at = new Float32Array(n * 3), sway = new Uint8Array(n * 3), mid = new Float32Array(n * 3), normal = new Int16Array(n * 3), tint = new Uint8Array(n * 4);
  let wide = 0, high = 0;
  own.from.forEach((f, v) => {
    for (let e = 0; e < 3; e++) at[v * 3 + e] = from[f * 3 + e];
    sway.set([byte(moves[f * 3] / SWAYS), byte(moves[f * 3 + 1] * 4), byte(moves[f * 3 + 2])], v * 3);
    (wide = Math.max(wide, Math.sqrt(from[f * 3] * from[f * 3] + from[f * 3 + 2] * from[f * 3 + 2]))), (high = Math.max(high, from[f * 3 + 1]));
  });
  h.faces.forEach((f, t) => {
    const a = own.index[t * 3], b = own.index[t * 3 + 1], c = own.index[t * 3 + 2];
    for (let e = 0; e < 3; e++) (mid[a * 3 + e] = (at[a * 3 + e] + at[b * 3 + e] + at[c * 3 + e]) / 3 - at[a * 3 + e]), (normal[a * 3 + e] = short(f.way[e])), (tint[a * 4 + e] = byte((f.tint[e] * 128) / 255));
    tint[a * 4 + 3] = f.paint;
  });
  return { at, mid, sway, normal, tint, index: Uint16Array.from(own.index), paints, wide, high };
}
const cornerOf = (b: Buffers, i: number): number => (b.index ? b.index[i] : i), cornersIn = (b: Buffers): number => (b.index ? b.index.length : b.position.length / 3);

export function thingFacets(mesh: Mesh): ThingFacets {
  const h = heap(), paints: number[] = [], had = new Map<string, number>();
  Object.entries(mesh.paints).forEach(([name, p]) => {
    const own = paints.length / MANY;
    let bole = -1;
    paintInto(paints, p);
    for (const g of mesh.groups) {
      const b = g.parts[name];
      if (!b) continue;
      for (let t = 0; t < cornersIn(b); t += 3) {
        const way: P3 = [0, 0, 0], tint: P3 = [0, 0, 0], c: number[] = [];
        let stalk = !!p.turns;
        for (let e = 0; e < 3; e++) {
          const v = cornerOf(b, t + e), k = [0, 1, 2, 3, 4, 5].map((q) => (q < 3 ? b.position[v * 3 + q] : b.sway ? b.sway[v * 3 + q - 3] : 0)), key = k.join();
          for (let q = 0; q < 3; q++) (way[q] += b.normal[v * 3 + q]), (tint[q] += b.color[v * 3 + q] / 3);
          let at = had.get(key);
          if (at === undefined) had.set(key, (at = h.at.length / 3)), h.at.push(k[0], k[1], k[2]), h.sway.push(k[3], k[4], k[5]);
          c.push(at), (stalk &&= b.uv[v * 2] === AT_STALK[0] && b.uv[v * 2 + 1] === AT_STALK[1]);
        }
        if (c[0] === c[1] || c[1] === c[2] || c[2] === c[0]) continue;
        // (from afar the wood is laid in with the leaves, and does not turn with them)
        if (stalk && bole < 0) (bole = paints.length / MANY), paintInto(paints, { color: p.color, kind: 'matte' });
        h.index.push(...c), h.faces.push({ way: unit(way), tint, paint: stalk ? bole : own });
      }
    }
  });
  return told(h, paints);
}

/** The same thing from so far that it is all of one lump: its outline, as wide at two heights as it is there, and what it is of for the most part. */
export function farFacets(mesh: Mesh, seed: number): ThingFacets {
  // (what it is of: the paint that covers the most, seen from the side)
  let most: Paint | undefined, shape: Buffers | undefined, best = 0, tint: P3 = [0, 0, 0];
  for (const [name, p] of Object.entries(mesh.paints)) for (const g of mesh.groups) {
    const b = g.parts[name];
    if (!b) continue;
    let all = 0;
    const sum: P3 = [0, 0, 0];
    for (let t = 0; t < cornersIn(b); t += 3) {
      const own: P3 = [0, 0, 0], c = [0, 1, 2].map((e): P3 => { const v = cornerOf(b, t + e); for (let q = 0; q < 3; q++) own[q] += b.color[v * 3 + q] / 3; return [b.position[v * 3], b.position[v * 3 + 1], b.position[v * 3 + 2]]; });
      const n = cross([c[1][0] - c[0][0], c[1][1] - c[0][1], c[1][2] - c[0][2]], [c[2][0] - c[0][0], c[2][1] - c[0][1], c[2][2] - c[0][2]]), area = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
      all += area;
      for (let q = 0; q < 3; q++) sum[q] += own[q] * area;
    }
    if (all > best) (best = all), (most = p), (shape = b), (tint = [sum[0] / all, sum[1] / all, sum[2] / all]);
  }
  const h = heap(), paints: number[] = [];
  if (!shape || !most) return told(h, paints);
  paintInto(paints, most);
  const at = shape.position, SIDES = 5, AT = [0.22, 0.6], FROM = [0, 0.42, 0, 0.88], TO = [0.5, 0.8, 0.12, 1], ring: P3[] = [], wide: number[] = [];
  let low = Infinity, high = -Infinity, bends = 0;
  for (let v = 0; v < at.length; v += 3) (low = Math.min(low, at[v + 1])), (high = Math.max(high, at[v + 1])), (bends = Math.max(bends, shape.sway ? shape.sway[v] : 0));
  low = Math.max(low, 0);
  // as wide as it is there for the most part, and its middle where that has it; and so at its foot and at its top
  for (let r = 0; r < 4; r++) {
    const mid: P3 = [0, 0, 0], inside = (v: number): boolean => { const k = Math.max(0, at[v + 1] - low) / Math.max(high - low, 1e-6); return k >= FROM[r] && k <= TO[r]; };
    let n = 0, sum = 0;
    for (let v = 0; v < at.length; v += 3) if (inside(v)) (mid[0] += at[v]), (mid[2] += at[v + 2]), n++;
    if (n > 0) (mid[0] /= n), (mid[2] /= n);
    for (let v = 0; v < at.length; v += 3) if (inside(v)) { const x = at[v] - mid[0], z = at[v + 2] - mid[2]; sum += x * x + z * z; }
    ring.push(mid), wide.push(n > 0 ? 1.25 * Math.sqrt(sum / n) : 0);
  }
  // (what sits wide on the ground has a flat foot, as a clump of box does, and no point to stand on; and what is wide at the top is flatter there)
  const flat = low < 0.1 * high && wide[2] > 0.6 * wide[0];
  (ring[0][1] = flat ? low : lerp(low, high, AT[0])), (ring[1][1] = lerp(low, high, lerp(AT[1], 0.86, clamp((wide[3] / Math.max(wide[1], 1e-6) - 0.3) / 0.4))));
  const put = (x: number, y: number, z: number): void => void (h.at.push(Math.fround(x), Math.fround(y), Math.fround(z)), h.sway.push(bends * (y / high) * (y / high), 0, 0.5));
  for (let r = 0; r < 2; r++) for (let i = 0; i < SIDES; i++) {
    const a = ((i + r * 0.5 + (roll2(seed, i, r) - 0.5) * 0.6) / SIDES) * TAU, k = wide[r] * (0.85 + 0.3 * roll2(seed, i, r + 2));
    put(ring[r][0] + cos(a) * k, ring[r][1] + (flat && !r ? 0 : (roll2(seed, i, r + 4) - 0.5) * 0.16 * (high - low)), ring[r][2] + sin(a) * k);
  }
  put(ring[1][0], high, ring[1][2]);
  // (its foot, that nothing shows under it)
  put(ring[0][0], low, ring[0][2]);
  const tri = (a: number, b: number, c: number, light: number): void => {
    const p = [0, 1, 2].map((e) => h.at[b * 3 + e] - h.at[a * 3 + e]) as P3, q = [0, 1, 2].map((e) => h.at[c * 3 + e] - h.at[a * 3 + e]) as P3, k = light * lerp(0.9, 1.1, roll2(seed, h.faces.length, 9));
    h.faces.push({ way: unit(cross(p, q)), tint: [tint[0] * k, tint[1] * k, tint[2] * k], paint: 0 }), h.index.push(a, b, c);
  };
  for (let i = 0; i < SIDES; i++) {
    const n = (i + 1) % SIDES;
    if (!flat) tri(2 * SIDES + 1, i, n, 0.72);
    tri(i, SIDES + i, n, 0.92), tri(n, SIDES + i, SIDES + n, 1), tri(SIDES + i, 2 * SIDES, SIDES + n, 1.1);
  }
  return told(h, paints);
}

/** What a plot's things are like beside their places, two a thing: how much of the sky is shut out over it by the trees round it (0 to 1); and of a rock how much moss it has. */
export function aboutOf(land: Land, s: Strewn): Float32Array {
  // (as it is in the middle of its eight metres)
  const o = new Float32Array(s.count * 2), rock = s.layer === 'rocks' || s.layer === 'stones', N = 8, SQUARE = PLOT / N, shut = new Array<number>(N * N).fill(-1), at = (v: number): number => clamp(Math.floor(v / SQUARE), 0, N - 1);
  for (let k = 0; k < s.count; k++) {
    const x = s.at[k * 3], z = s.at[k * 3 + 2], i = at(x - s.px * PLOT), j = at(z - s.pz * PLOT), q = j * N + i;
    if (shut[q] < 0) { const u = (s.px * N + i + 0.5) * SQUARE, v = (s.pz * N + j + 0.5) * SQUARE; shut[q] = treesOver(landAt(land, u, v), u, v)[0]; }
    o[k * 2] = shut[q];
    if (rock) {
      const own = landAt(land, x, z), a = clamp(Math.round((x + own.model.size[0] / 2) / own.cell), 0, own.nx - 1), b = clamp(Math.round((z + own.model.size[1] / 2) / own.cell), 0, own.nz - 1);
      o[k * 2 + 1] = clamp((land.model.climate.rain - 0.35) * 1.5 + (own.damp[b * own.nx + a] / 255 - 0.45) * 0.8 + (s.tint[k] - 0.5) * 0.5, 0, 1);
    }
  }
  return o;
}
