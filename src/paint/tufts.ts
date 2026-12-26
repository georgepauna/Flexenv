// Grass and flowers as they are drawn round an eye. What is strewn is an anchor to some metres of sward; here each has its tufts put about it, square by square, every one
// with the colour of the ground at its foot, so that nobody sees where the grass ends, and a number it goes by: as many as a distance asks for are the first so many of a square.
import { speciesOf } from '../flora';
import { coverAt, groundAt, type Land } from '../land';
import { cos, sin } from '../maths';
import { landAt } from '../mesh/around';
import { PLOT, type Strewn } from '../scatter';
import { lightOf } from '../sky/tint';
import { SURFACE_IDS, surfaceInfo } from '../surface/ids';
import { noises, NOISES } from './ground';
import { sizesOf } from './things';

/** Squares along a side of a plot, by layer: flowers are few. */
export const SQUARES = { grass: 8, small: 4 } as const;
/** A run of one kind in a square, by its place in the plot's `kinds`: from where, how many. */
export interface Run {
  kind: number;
  from: number;
  n: number;
}
/** Tufts of a square, kind by kind and in each by the number a tuft goes by, the least first. */
export interface Tufts {
  runs: Run[];
  /** Three numbers a tuft: where its foot is. */
  at: Float32Array;
  turn: Float32Array;
  scale: Float32Array;
  /** Two numbers a tuft, as in `Strewn`. */
  lean: Float32Array;
  /** Two numbers a tuft: how much wider and higher than the first of its kind it is. */
  size: Float32Array;
  variant: Uint8Array;
  tint: Float32Array;
  /** Three numbers a tuft: the roots of the ground's red, green and blue (a byte of each goes further in the dark). */
  ground: Uint8Array;
  /** The number it goes by, 0 to 1. */
  by: Float32Array;
}
interface Sorted {
  order: Uint32Array;
  first: Uint32Array;
}
const sorted = new WeakMap<Strewn, Sorted>();
/** What is strewn in a plot sorted by square and in that by kind: `first` says where each run begins in `order`. */
function sortedOf(s: Strewn): Sorted {
  let o = sorted.get(s);
  if (o) return o;
  const wide = SQUARES[s.layer as 'grass'], side = PLOT / wide, x0 = s.px * PLOT, z0 = s.pz * PLOT, slots = wide * wide * s.kinds.length, first = new Uint32Array(slots + 1), order = new Uint32Array(s.count), slot = new Uint16Array(s.count);
  const on = (v: number): number => Math.min(wide - 1, Math.max(0, Math.floor(v / side)));
  for (let i = 0; i < s.count; i++) first[(slot[i] = (on(s.at[i * 3 + 2] - z0) * wide + on(s.at[i * 3] - x0)) * s.kinds.length + s.kind[i]) + 1]++;
  for (let k = 0; k < slots; k++) first[k + 1] += first[k];
  const at = first.slice();
  for (let i = 0; i < s.count; i++) order[at[slot[i]]++] = i;
  sorted.set(s, (o = { order, first }));
  return o;
}
/** What of a plot stands in one of its squares (row by row from its least corner), kind by kind, by its place in `order`. */
export function anchorsIn(s: Strewn, square: number): { order: Uint32Array; runs: Run[] } {
  const { order, first } = sortedOf(s), k = s.kinds.length;
  return { order, runs: s.kinds.map((_, kind): Run => ((o) => ({ kind, from: first[o], n: first[o + 1] - first[o] }))(square * k + kind)).filter((r) => r.n) };
}
/** How low the feet in a square are, and how high what stands on them. */
export function heightsIn(s: Strewn, square: number): [low: number, high: number] {
  const { order, runs } = anchorsIn(s, square);
  let low = Infinity, high = -Infinity;
  for (const { kind, from, n } of runs) {
    const tall = sizesOf(s.layer, s.kinds[kind]).size[0][1];
    for (let k = from; k < from + n; k++) ((y) => ((low = Math.min(low, y)), (high = Math.max(high, y + tall))))(s.at[order[k] * 3 + 1]);
  }
  return [low, high];
}

let blots: Uint8Array | undefined;
/** One of the soft noises the ground has its spots by, `u` and `v` in widths of their picture. */
function spot(u: number, v: number, c: number): number {
  const p = (blots ??= noises().blots), x = (u - Math.floor(u)) * NOISES, z = (v - Math.floor(v)) * NOISES, i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, at = (a: number, b: number): number => p[((b & (NOISES - 1)) * NOISES + (a & (NOISES - 1))) * 4 + c];
  return ((at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz) / 255;
}
/** What colour the ground is at a place, as light: what lies there, gone over towards its other colour by the same spots as the ground's own shader has. */
export function toneAt(land: Land, x: number, z: number): [number, number, number] {
  const blot = (c: number): number => Math.min(1, Math.max(0, ((spot(x / 41 + 0.13, z / 41 + 0.41, c) + spot((0.8 * x - 0.6 * z) / 233, (0.6 * x + 0.8 * z) / 233, c)) / 2 - 0.5) * 1.25 + 0.5)), b = [blot(0), blot(1), blot(2)], broad = spot(z / 610, x / 610, 0), sum: [number, number, number] = [0, 0, 0];
  let all = 0;
  for (const [id, share] of coverAt(landAt(land, x, z), x, z, { wide: 1.2 })) {
    const i = surfaceInfo(SURFACE_IDS[id]), own = lightOf(i.color), as = lightOf(land.model.look.paints?.[i.id] ?? i.color), other = lightOf(i.varies);
    const n = Math.min(1, Math.max(0, (b[id & 1] * 0.45 + broad * 0.55 - 0.36) / 0.38)), over = n * n * (3 - 2 * n) * 0.85, k = share * (0.88 + 0.24 * b[(id & 1) + 1]);
    for (let c = 0; c < 3; c++) sum[c] += (as[c] + ((other[c] * as[c]) / own[c] - as[c]) * over) * k;
    all += share;
  }
  return [sum[0] / (all || 1), sum[1] / (all || 1), sum[2] / (all || 1)];
}

/**
 * Tufts that stand about each anchor: enough that they touch, whatever their size, on a machine that can do everything, and more
 * of them where a tuft is but some thin blades. Flowers stand where they were strewn, and what was sown stands in its rows.
 */
const about = (s: Strewn, kind: string, wide: number, blades: boolean): number => (s.layer === 'small' || speciesOf(kind).form !== 'grass' ? 1 : Math.min(blades ? 6 : 5, Math.max(1.6, (blades ? 3 : 2) / (wide * wide))));
/** The tufts of a square: as many about each anchor as `thick` (0 to 1) says, and more where the look has grass in `blades`. */
export function tuftsIn(land: Land, s: Strewn, square: number, o: { blades: boolean; thick: number }): Tufts {
  const { order, runs: anchors } = anchorsIn(s, square), wide = SQUARES[s.layer as 'grass'], side = PLOT / wide, x0 = s.px * PLOT + (square % wide) * side, z0 = s.pz * PLOT + Math.floor(square / wide) * side, NET = 5, per = (NET - 1) / side, net = new Float32Array(NET * NET * 4), keys: Float64Array[] = [], runs: Run[] = [];
  // the ground's colour on a net of points, and how it lies
  for (let j = 0; j < NET; j++) for (let i = 0; i < NET; i++) {
    const x = x0 + i / per, z = z0 + j / per, [r, g, b] = toneAt(land, x, z);
    net.set([Math.sqrt(Math.min(1, r)), Math.sqrt(Math.min(1, g)), Math.sqrt(Math.min(1, b)), groundAt(land, x, z)], (j * NET + i) * 4);
  }
  /** What the net says at a place in the square, `u` and `v` in its steps. */
  const read = (u: number, v: number, c: number): number => {
    const x = Math.min(NET - 1.001, Math.max(0, u)), z = Math.min(NET - 1.001, Math.max(0, v)), i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, q = (j * NET + i) * 4 + c;
    return (net[q] * (1 - fx) + net[q + 4] * fx) * (1 - fz) + (net[q + NET * 4] * (1 - fx) + net[q + NET * 4 + 4] * fx) * fz;
  };
  const sizes = anchors.map((a) => sizesOf(s.layer, s.kinds[a.kind]).size);
  let n = 0;
  anchors.forEach(({ kind, from, n: many }, r) => {
    // one number holds the number a tuft goes by, its anchor and which about it it is, so that sorting numbers sorts tufts
    const alone = about(s, s.kinds[kind], sizes[r][0][0], o.blades), much = alone > 1 ? alone * o.thick : Math.max(0.5, o.thick), each = Math.ceil(much), key = new Float64Array(many * each);
    let c = 0;
    for (let k = from; k < from + many; k++) for (let e = 0; e < each; e++) {
      const rank = ((Math.imul(s.number[order[k]] * 8 + e + 1, 0x9e3779b1) >>> 0) / 4294967296 + s.turn[order[k]]) % 1;
      if (rank < much / each) key[c++] = Math.floor(((rank * each) / much) * 65536) * 1048576 + order[k] * 8 + e;
    }
    keys.push(key.subarray(0, c).sort()), runs.push({ kind, from: n, n: c }), (n += c);
  });
  const t: Tufts = { runs, at: new Float32Array(n * 3), turn: new Float32Array(n), scale: new Float32Array(n), lean: new Float32Array(n * 2), size: new Float32Array(n * 2), variant: new Uint8Array(n), tint: new Float32Array(n), ground: new Uint8Array(n * 3), by: new Float32Array(n) };
  runs.forEach(({ from }, r) => keys[r].forEach((key, w) => {
    const low = key % 1048576, i = Math.floor(low / 8), e = low % 8, k = from + w, size = sizes[r], v = (s.variant[i] + e) % size.length, own = size[v], first = size[0];
    let x = s.at[i * 3], y = s.at[i * 3 + 1], z = s.at[i * 3 + 2];
    if (e) {
      const a = s.turn[i] * 5 + e * 2.4, far = Math.min(0.55, Math.max(0.35, first[0]) * (0.4 + 0.6 * ((e * 0.618 + s.tint[i] * 7) % 1))), bx = x + cos(a) * far, bz = z + sin(a) * far;
      (y += read((bx - x0) * per, (bz - z0) * per, 3) - read((x - x0) * per, (z - z0) * per, 3)), (x = bx), (z = bz);
    }
    (t.at[k * 3] = x), (t.at[k * 3 + 1] = y), (t.at[k * 3 + 2] = z), (t.turn[k] = s.turn[i] + e * 1.9), (t.scale[k] = s.scale[i] * (e ? 0.94 : 1)), (t.lean[k * 2] = s.lean[i * 2]), (t.lean[k * 2 + 1] = s.lean[i * 2 + 1]);
    (t.size[k * 2] = own[0] / first[0]), (t.size[k * 2 + 1] = own[1] / first[1]), (t.variant[k] = v), (t.tint[k] = (s.tint[i] + e * 0.17) % 1), (t.by[k] = Math.floor(key / 1048576) / 65536);
    for (let c = 0; c < 3; c++) t.ground[k * 3 + c] = Math.round(255 * read((x - x0) * per, (z - z0) * per, c));
  }));
  return t;
}
