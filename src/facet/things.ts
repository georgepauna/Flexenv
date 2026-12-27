// Plants and rocks as closed meshes of few triangles: what `flora` and `rocks` make for a look of shards, told by the corner, and a shape of a score of triangles for whoever is far off.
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

/** The least of a thing there is: level 3 is of some twenty triangles, whatever it is. */
export const LEAST = 3;
/** Metres that 255 stands for in how far a bough is moved. */
export const SWAYS = 2;
export interface ThingFacets {
  /** Three a vertex, metres from its foot. */
  at: Float32Array;
  /** Three a vertex: how far wind moves its bough (255: `SWAYS` metres) and its leaf (255: a quarter of a metre), and when. */
  sway: Uint8Array;
  /** Three a vertex, in 16 bits: the way it faces between all its triangles. */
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
/** Corners as they come: where they are, how they sway, the sum of how their triangles face and are tinted, and by which of the paints. */
interface Heap { at: number[]; sway: number[]; way: P3[]; tint: P3[]; times: number[]; paint: number[]; index: number[]; first: P3[] }
const heap = (): Heap => ({ at: [], sway: [], way: [], tint: [], times: [], paint: [], index: [], first: [] });
function told(h: Heap, paints: number[]): ThingFacets {
  // (as they are kept, so that what is reckoned from them is the same in every language)
  const at = Float32Array.from(h.at), moves = Float32Array.from(h.sway), n = h.paint.length, sway = new Uint8Array(n * 3), normal = new Int16Array(n * 3), tint = new Uint8Array(n * 4);
  let wide = 0, high = 0;
  for (let v = 0; v < n; v++) {
    const way = unit(h.way[v]);
    sway.set([byte(moves[v * 3] / SWAYS), byte(moves[v * 3 + 1] * 4), byte(moves[v * 3 + 2])], v * 3);
    for (let e = 0; e < 3; e++) (normal[v * 3 + e] = short(way[e])), (tint[v * 4 + e] = byte(((h.tint[v][e] / h.times[v]) * 128) / 255));
    tint[v * 4 + 3] = h.paint[v];
    (wide = Math.max(wide, Math.sqrt(at[v * 3] * at[v * 3] + at[v * 3 + 2] * at[v * 3 + 2]))), (high = Math.max(high, at[v * 3 + 1]));
  }
  // (the cloth of a triangle is laid by its first corner: the one that looks most as the triangle itself does, or it is drawn out into stripes)
  const index = Uint16Array.from(h.index);
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]], p = v.map((i): P3 => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]]), g = cross([p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]);
    const by = v.map((i) => Math.abs(normal[i * 3] * g[0] + normal[i * 3 + 1] * g[1] + normal[i * 3 + 2] * g[2])), e = by[1] > by[0] && by[1] >= by[2] ? 1 : by[2] > by[0] ? 2 : 0;
    for (let q = 0; q < 3; q++) index[t + q] = v[(e + q) % 3];
  }
  return { at, sway, normal, tint, index, paints, wide, high };
}
const cornerOf = (b: Buffers, i: number): number => (b.index ? b.index[i] : i), cornersIn = (b: Buffers): number => (b.index ? b.index.length : b.position.length / 3);

/** How much a stone's tone may be another than that of the next it lies on. */
const STONES = 0.62;
/** Of what is laid of many stones, a dry wall or a cairn, each has a tone of its own: they are told apart by having no corner in common. */
function stoned(h: Heap): void {
  const spots = new Map<string, number>(), spot = h.paint.map((_, v) => { const k = `${h.at[v * 3]},${h.at[v * 3 + 1]},${h.at[v * 3 + 2]}`; return spots.get(k) ?? (spots.set(k, spots.size), spots.size - 1); });
  const of = Array.from({ length: spots.size }, (_, i) => i), root = (i: number): number => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; };
  for (let t = 0; t < h.index.length; t += 3) for (const e of [1, 2]) { const a = root(spot[h.index[t]]), b = root(spot[h.index[t + e]]); of[Math.max(a, b)] = Math.min(a, b); }
  const nth = new Map<number, number>();
  for (const s of spot) if (!nth.has(root(s))) nth.set(root(s), nth.size);
  if (nth.size < 3) return;
  for (let v = 0; v < h.paint.length; v++) {
    const n = nth.get(root(spot[v]))!, tone = 1 + (roll2(nth.size, n, 1) - 0.5) * STONES, warm = (roll2(nth.size, n, 2) - 0.5) * 0.16;
    (h.tint[v][0] *= tone * (1 + warm)), (h.tint[v][1] *= tone), (h.tint[v][2] *= tone * (1 - warm));
  }
}
/** `stone`: it is a rock. */
export function thingFacets(mesh: Mesh, stone = false): ThingFacets {
  const h = heap(), paints: number[] = [], had = new Map<string, number>();
  Object.entries(mesh.paints).forEach(([name, p]) => {
    const own = paints.length / MANY, hard = p.kind !== 'leaf' && !p.turns;
    let bole = -1;
    paintInto(paints, p);
    for (const g of mesh.groups) {
      const b = g.parts[name];
      if (!b) continue;
      for (let t = 0; t < cornersIn(b); t += 3) {
        const from = [0, 1, 2].map((e) => cornerOf(b, t + e)), stalk = !!p.turns && from.every((v) => b.uv[v * 2] === AT_STALK[0] && b.uv[v * 2 + 1] === AT_STALK[1]);
        // (from afar the wood is laid in with the leaves, and does not turn with them)
        if (stalk && bole < 0) (bole = paints.length / MANY), paintInto(paints, { color: p.color, kind: 'matte' });
        const one = (v: number, w: number): boolean => [0, 1, 2].every((q) => b.position[v * 3 + q] === b.position[w * 3 + q]);
        if (one(from[0], from[1]) || one(from[1], from[2]) || one(from[2], from[0])) continue;
        for (const v of from) {
          const way = [0, 1, 2].map((q) => b.normal[v * 3 + q]), k = [0, 1, 2, 3, 4, 5].map((q) => (q < 3 ? b.position[v * 3 + q] : b.sway ? b.sway[v * 3 + q - 3] : 0)), paint = stalk ? bole : own;
          // (the two sides of a leaf are two corners in one place; and so are the sides of what has edges, or its light and the cloth on it would go round them)
          const add = (side: number): number => {
            const key = `${k.join()},${paint},${side}`;
            let i = had.get(key);
            if (i === undefined) had.set(key, (i = h.paint.length)), h.at.push(k[0], k[1], k[2]), h.sway.push(k[3], k[4], k[5]), h.way.push([0, 0, 0]), h.tint.push([0, 0, 0]), h.times.push(0), h.paint.push(paint), h.first.push(way as P3);
            return i;
          };
          let i = add(0);
          const along = (w: P3): number => w[0] * way[0] + w[1] * way[1] + w[2] * way[2];
          if (hard) for (let side = 1; side < 6 && along(h.first[i]) < 0.6; side++) i = add(side);
          else if (along(h.way[i]) < 0) i = add(1);
          for (let q = 0; q < 3; q++) (h.way[i][q] += way[q]), (h.tint[i][q] += b.color[v * 3 + q]);
          h.times[i]++, h.index.push(i);
        }
      }
    }
  });
  if (stone) stoned(h);
  return told(h, paints);
}

/** How far a stem that is seen from afar goes into the ground, for there that is laid out more coarsely than what stands on it; and how much thicker it is than it is. Of its height. */
const ROOTED = 0.03, STOUT = 0.006;
/** The same thing from so far that it is all of one lump: its outline, as wide at two heights as it is there, and what it is of for the most part. A tree is that on a stem, and a dead one a stem and two boughs. */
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
  // (a dozen triangles with half of them gone are no haze of twigs)
  for (let s = 0; s < 4; s++) if (paints[s * 4 + 3] > 0) paints[s * 4 + 3] = 1;
  const at = shape.position, uv = shape.uv, AT = [0.22, 0.6], FROM = [0, 0.42, 0, 0.88], TO = [0.5, 0.8, 0.12, 1], ring: P3[] = [], wide: number[] = [];
  // (the wood of a tree is laid in with its leaves: what is not of that is its crown)
  const turns = !!most.turns, wood = (v: number): boolean => turns && uv[(v / 3) * 2] === AT_STALK[0] && uv[(v / 3) * 2 + 1] === AT_STALK[1];
  let low = Infinity, high = -Infinity, bends = 0, crown = Infinity;
  for (let v = 0; v < at.length; v += 3) (low = Math.min(low, at[v + 1])), (high = Math.max(high, at[v + 1])), (bends = Math.max(bends, shape.sway ? shape.sway[v] : 0)), (crown = wood(v) ? crown : Math.min(crown, at[v + 1]));
  low = Math.max(low, 0);
  // (one whose leaves begin near the ground is a bush, and that lies on it)
  const clad = crown > low + 0.04 * high && crown < high, tree = clad && crown > 0.15 * high;
  if (tree) low = crown;
  // as wide as it is there for the most part, and its middle where that has it; and so at its foot and at its top
  for (let r = 0; r < 4; r++) {
    const mid: P3 = [0, 0, 0], inside = (v: number): boolean => { if (clad && wood(v)) return false; const k = Math.max(0, at[v + 1] - low) / Math.max(high - low, 1e-6); return k >= FROM[r] && k <= TO[r]; };
    let n = 0, sum = 0;
    for (let v = 0; v < at.length; v += 3) if (inside(v)) (mid[0] += at[v]), (mid[2] += at[v + 2]), n++;
    if (n > 0) (mid[0] /= n), (mid[2] /= n);
    for (let v = 0; v < at.length; v += 3) if (inside(v)) { const x = at[v] - mid[0], z = at[v + 2] - mid[2]; sum += x * x + z * z; }
    ring.push(mid), wide.push(n > 0 ? 1.25 * Math.sqrt(sum / n) : 0);
  }
  // (what sits wide on the ground has a flat foot, as a clump of box does, and no point to stand on, and nor has a clump of sedge or a fern; and what is wide at the top is flatter there)
  const stem = !clad && (low > 0.05 * high || (high > 2 && wide[2] < 0.5 * wide[1])), flat = clad || stem || wide[2] > 0.6 * wide[0] || (most.kind === 'leaf' && high > 0.6 && wide[1] > 0.35 * high), SIDES = tree || stem ? 4 : 5;
  (ring[0][1] = stem ? 0 : tree ? low : flat ? low - ROOTED * high : lerp(low, high, AT[0])), (ring[1][1] = lerp(low, high, lerp(AT[1], 0.86, clamp((wide[3] / Math.max(wide[1], 1e-6) - 0.3) / 0.4))));
  // (the higher its crown begins the narrower its foot)
  if (stem) (wide[0] = 0.62 * wide[1]), (wide[1] *= 1.12), (ring[1][1] = 0.48 * high), (ring[0] = [ring[1][0], 0, ring[1][2]]);
  if (flat && !stem && !tree && most.kind === 'leaf') wide[0] = Math.max(wide[0], 0.85 * wide[1]);
  if (tree) (ring[1][1] = lerp(low, high, 0.52)), (wide[0] *= 0.86), (wide[1] *= 1.06);
  const put = (x: number, y: number, z: number, paint = 0): void => void (h.at.push(Math.fround(x), Math.fround(y), Math.fround(z)), h.sway.push(bends * (y / high) * (y / high), 0, 0.5), h.way.push([0, 0, 0]), h.tint.push([0, 0, 0]), h.times.push(0), h.paint.push(paint));
  const tri = (a: number, b: number, c: number, light: number, of = tint): void => {
    const p = [0, 1, 2].map((e) => h.at[b * 3 + e] - h.at[a * 3 + e]) as P3, q = [0, 1, 2].map((e) => h.at[c * 3 + e] - h.at[a * 3 + e]) as P3, way = unit(cross(p, q));
    for (const v of [a, b, c]) { for (let e = 0; e < 3; e++) (h.way[v][e] += way[e]), (h.tint[v][e] += of[e] * light); h.times[v]++, h.index.push(v); }
  };
  /** Three sides that end in a point. */
  const spike = (from: P3, to: P3, thick: number, paint: number, of: P3): void => {
    const first = h.paint.length, turn = roll2(seed, first, 7);
    for (let i = 0; i < 3; i++) { const a = ((i + turn) / 3) * TAU; put(from[0] + cos(a) * thick, from[1], from[2] + sin(a) * thick, paint); }
    put(to[0], to[1], to[2], paint);
    for (let i = 0; i < 3; i++) tri(first + i, first + 3, first + ((i + 1) % 3), 1, of);
  };
  if (stem && !turns && shape === mesh.groups[0].parts.bark) {
    const foot: P3 = [ring[2][0], -ROOTED * high, ring[2][2]], thick = 0.7 * wide[2] + STOUT * high;
    spike(foot, [ring[1][0], high, ring[1][2]], thick, 0, tint);
    for (let i = 0; i < 2; i++) {
      const a = (i * 0.5 + 0.3 * roll2(seed, i, 8)) * TAU, from = high * (0.42 + 0.16 * i), k = 1.3 * wide[1];
      spike([lerp(foot[0], ring[1][0], from / high), from, lerp(foot[2], ring[1][2], from / high)], [ring[1][0] + cos(a) * k, from + 0.32 * high, ring[1][2] + sin(a) * k], 0.5 * thick, 0, tint);
    }
    return told(h, paints);
  }
  for (let r = 0; r < 2; r++) for (let i = 0; i < SIDES; i++) {
    const a = ((i + r * 0.5 + (roll2(seed, i, r) - 0.5) * 0.6) / SIDES) * TAU, k = wide[r] * (0.78 + 0.44 * roll2(seed, i, r + 2));
    put(ring[r][0] + cos(a) * k, ring[r][1] + (flat && !tree && !r ? 0 : (roll2(seed, i, r + 4) - 0.5) * (stem ? 0.34 : tree && !r ? 0.12 : 0.2) * (high - low)), ring[r][2] + sin(a) * k);
  }
  // (its top stands over one side of it: a row of points is a fence)
  { const a = roll2(seed, 0, 6) * TAU, k = stem ? 0.42 * wide[1] : tree ? 0.25 * wide[1] : 0; put(ring[1][0] + cos(a) * k, high, ring[1][2] + sin(a) * k); }
  // (its foot, that nothing shows under it)
  put(ring[0][0], low, ring[0][2]);
  for (let i = 0; i < SIDES; i++) {
    const n = (i + 1) % SIDES;
    if (!flat) tri(2 * SIDES + 1, i, n, 0.72);
    tri(i, SIDES + i, n, stem ? 0.3 : 0.92), tri(n, SIDES + i, SIDES + n, stem ? 0.5 : 1), tri(SIDES + i, 2 * SIDES, SIDES + n, stem ? 0.75 : 1.1);
  }
  if (tree) {
    tri(0, 1, 2, 0.6), tri(0, 2, 3, 0.6);
    // its stem: as thick as it is over its foot, and it ends within the crown
    const foot: P3 = [0, 0, 0], own: P3 = [0, 0, 0];
    let n = 0, thick = 0;
    for (let v = 0; v < at.length; v += 3) if (wood(v) && at[v + 1] < 0.4 * low) { (foot[0] += at[v]), (foot[2] += at[v + 2]), n++; for (let e = 0; e < 3; e++) own[e] += shape.color[v + e]; }
    if (n > 0) for (let e = 0; e < 3; e++) (foot[e] /= n), (own[e] /= n);
    for (let v = 0; v < at.length; v += 3) if (wood(v) && at[v + 1] < 0.4 * low) thick += Math.sqrt((at[v] - foot[0]) * (at[v] - foot[0]) + (at[v + 2] - foot[2]) * (at[v + 2] - foot[2])) / n;
    paintInto(paints, { color: most.color, kind: 'matte' }), (foot[1] = -ROOTED * high);
    spike(foot, [ring[1][0], lerp(low, ring[1][1], 0.8), ring[1][2]], thick + STOUT * high, 1, own);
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
