// Wood: arithmetic of points, bark laid round a line, and colours told beside a paint's own. Used by whatever has a stem.
import type { P3, V2 } from '../../geom';
import { clamp, cos, pow, sin, TAU } from '../../maths';
import { cross, Sink, unit } from '../../mesh/build';
import { roll2 } from '../../rng';

export const plus = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const less = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const times = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const mixed = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const long = (a: P3): number => Math.sqrt(dot(a, a));
/** What of `a` is square to `n`, made one long: `a` turned as little as may be. */
export const square = (a: P3, n: P3): P3 => {
  const s = plus(a, n, -dot(a, n));
  return dot(s, s) > 1e-8 ? unit(s) : unit(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [0, 0, 1]));
};
/** A direction turned about an axis (both one long). */
export const swung = (a: P3, axis: P3, by: number): P3 => {
  const c = cos(by), s = sin(by), x = cross(axis, a), k = dot(axis, a) * (1 - c);
  return [a[0] * c + x[0] * s + axis[0] * k, a[1] * c + x[1] * s + axis[1] * k, a[2] * c + x[2] * s + axis[2] * k];
};

const curve = (v: number): number => (v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4));
const back = (v: number): number => (v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055);
/** An sRGB colour as light. */
export const linearOf = (hex: string): P3 => [1, 3, 5].map((k) => curve(parseInt(hex.slice(k, k + 2), 16) / 255)) as P3;
export const hexOf = (n: number): string => '#' + n.toString(16).padStart(6, '0');
/** The tint that makes a paint of one colour look like another. */
export const tintTo = (paint: string, wanted: string): P3 => {
  const a = linearOf(paint), b = linearOf(wanted);
  return [b[0] / Math.max(a[0], 1e-3), b[1] / Math.max(a[1], 1e-3), b[2] / Math.max(a[2], 1e-3)];
};
/** A colour part of the way from one to another. */
export const between = (a: string, b: string, t: number): string => {
  const c = mixed(linearOf(a), linearOf(b), t);
  return hexOf(c.reduce((n, v) => n * 256 + Math.round(clamp(back(v)) * 255), 0));
};

export interface Bark {
  sides: number;
  /** How far out the bark stands beside the radius there: at an angle round the stem (0 to TAU) and a point of the line. */
  shape?: (angle: number, i: number) => number;
  tint?: (i: number, out: P3, angle: number) => P3;
  moves?: (i: number) => P3;
  /** Metres its picture covers: the bark then goes round a whole number of times, and shows no seam. */
  metres?: number;
  /** So many rings at its foot lie level, however the line leans: what is as wide as a root flare would else dip under the ground on one side. */
  level?: number;
  /** The end is closed: by a splintered stump of this many metres; 0 is a flat cut. */
  broken?: number;
}
/** How high a corner of a break stands: every other one a splinter, no two alike. */
const jag = (k: number, thick: number): number => (k & 1 ? 0.45 : -0.2) + roll2(Math.round(thick * 1000), k, 7) * 0.6;
/** Bark round a line, of any cross-section: roots that flare, ridges, buttresses. Its light follows the shape. */
export function pipe(to: Sink, line: readonly P3[], radii: ArrayLike<number>, o: Bark): void {
  const n = line.length, w = o.sides + 1, first = to.count, at: P3[] = [], outs: P3[] = [], tip = radii[n - 1] === 0;
  let side: P3 = [1, 0, 0], v = 0, thick = 0;
  for (let i = 0; i < n; i++) thick = Math.max(thick, radii[i]);
  const round = o.metres ? Math.max(1, Math.round((TAU * thick) / o.metres)) * o.metres : TAU * thick, vs: number[] = [];
  for (let i = 0; i < n; i++) {
    const t: P3 = i < (o.level ?? 0) ? [0, 1, 0] : unit(less(line[Math.min(n - 1, i + 1)], line[Math.max(0, i - 1)]));
    side = square(side, t);
    const other = cross(t, side);
    if (i) v += long(less(line[i], line[i - 1]));
    vs.push(v);
    for (let k = 0; k <= o.sides; k++) {
      const a = ((k % o.sides) / o.sides) * TAU, c = cos(a), z = sin(a), out: P3 = [side[0] * c + other[0] * z, side[1] * c + other[1] * z, side[2] * c + other[2] * z];
      const p = plus(line[i], out, radii[i] * (o.shape ? o.shape(a, i) : 1));
      outs.push(out), at.push(o.broken && i === n - 1 && !tip ? plus(p, t, o.broken * jag(k % o.sides, thick)) : p);
    }
  }
  for (let i = 0; i < n; i++) for (let k = 0; k <= o.sides; k++) {
    const q = k % o.sides, j = i * w, r = less(at[j + ((q + 1) % o.sides)], at[j + ((q + o.sides - 1) % o.sides)]), up = less(at[Math.min(n - 1, i + 1) * w + q], at[Math.max(0, i - 1) * w + q]);
    // (at a tip a ring has no width: it takes the way out it would have had)
    const f = cross(r, up), nor = dot(f, f) > 1e-14 && !(tip && i === n - 1) ? unit(f) : unit(plus(outs[j + q], unit(up), 0.3));
    const facing = dot(nor, outs[j + q]) < 0 ? times(nor, -1) : nor;
    to.vertex(at[j + k], facing, [(k / o.sides) * round, vs[i]], o.tint?.(i, facing, (q / o.sides) * TAU), o.moves?.(i));
  }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < o.sides; k++) {
    const a = first + i * w + k;
    to.tri(a, a + 1, a + w);
    if (!(tip && i === n - 2)) to.tri(a + 1, a + w + 1, a + w);
  }
  if (o.broken === undefined || tip) return;
  const e = (n - 1) * w, up = unit(less(line[n - 1], line[Math.max(0, n - 2)])), moves = o.moves?.(n - 1);
  const heart = to.vertex(plus(line[n - 1], up, -o.broken * 0.35), up, [round / 2, v], [1.25, 1.1, 0.9], moves), rim: number[] = [];
  for (let k = 0; k <= o.sides; k++) rim.push(to.vertex(at[e + k], up, [(k / o.sides) * round, v], [1.35, 1.2, 1], moves));
  for (let k = 0; k < o.sides; k++) to.tri(heart, rim[k], rim[k + 1]);
}
export interface Turned {
  sides: number;
  /** What a ring's width is multiplied by at an angle, and how much it is lifted there, metres. */
  shape?: (angle: number, i: number) => [wide: number, lift: number];
  tint?: (i: number, out: P3) => P3;
  moves?: (i: number) => P3;
}
/** A shape as from a lathe about an upright line: rings from the lowest within to the peak, which may turn back under themselves. */
export function lathe(to: Sink, rings: readonly { at: P3; wide: number }[], o: Turned): void {
  const n = rings.length, w = o.sides + 1, first = to.count, at: P3[] = [];
  for (let i = 0; i < n; i++) for (let k = 0; k <= o.sides; k++) {
    const a = ((k % o.sides) / o.sides) * TAU, [m, lift] = o.shape?.(a, i) ?? [1, 0], c = rings[i];
    at.push([c.at[0] + cos(a) * c.wide * m, c.at[1] + (c.wide ? lift : 0), c.at[2] - sin(a) * c.wide * m]);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k <= o.sides; k++) {
    const q = k % o.sides, a = (q / o.sides) * TAU, j = i * w, up = less(at[Math.min(n - 1, i + 1) * w + q], at[Math.max(0, i - 1) * w + q]), f = cross(less(at[j + ((q + 1) % o.sides)], at[j + ((q + o.sides - 1) % o.sides)]), up);
    const nor = rings[i].wide ? unit(f) : unit([cos(a) * 0.45, i ? 1 : -1, -sin(a) * 0.45]);
    to.vertex(at[j + k], nor, [(k / o.sides) * 4, at[j + k][1]], o.tint?.(i, nor), o.moves?.(i));
  }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < o.sides; k++) {
    const a = first + i * w + k;
    if (rings[i].wide) to.tri(a, a + 1, a + w);
    if (rings[i + 1].wide) to.tri(a + 1, a + w + 1, a + w);
  }
}
/** A skin over rows of points, each row as long as the last, its light that of its shape: a buttress, a slab of root. The front is the side away from the middles of the rows. */
export function skin(to: Sink, rows: readonly P3[][], o: { tint?: (p: P3, out: P3) => P3; moves?: P3 }): void {
  const n = rows.length, w = rows[0].length, first = to.count, nor: P3[] = [];
  let sense = 0;
  const mids = rows.map((r) => times(r.reduce((s, p) => plus(s, p), [0, 0, 0] as P3), 1 / w));
  for (let i = 0; i < n; i++) for (let j = 0; j < w; j++) {
    const f = unit(cross(less(rows[i][Math.min(w - 1, j + 1)], rows[i][Math.max(0, j - 1)]), less(rows[Math.min(n - 1, i + 1)][j], rows[Math.max(0, i - 1)][j])));
    nor.push(f), (sense += dot(f, less(rows[i][j], mids[i])));
  }
  let u = 0;
  for (let i = 0; i < n; i++) for (let j = 0, v = 0; j < w; j++) {
    if (j) v += long(less(rows[i][j], rows[i][j - 1]));
    else if (i) u += long(less(mids[i], mids[i - 1]));
    const f = sense < 0 ? times(nor[i * w + j], -1) : nor[i * w + j];
    to.vertex(rows[i][j], f, [u, v], o.tint?.(rows[i][j], f), o.moves);
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < w; j++) {
    const a = first + i * w + j, b = a + 1, c = a + w, d = c + 1;
    sense < 0 ? (to.tri(a, c, b), to.tri(b, c, d)) : (to.tri(a, b, c), to.tri(b, d, c));
  }
}
/** The tint that keeps one colour as nearly as it can on a paint that turns with the year: right in summer or nearly so, and a little grey, so that it is not far wrong when leaves turn. */
export function heldTo(turns: readonly string[], wanted: string): P3 {
  const all = turns.map((c) => tintTo(c, wanted)), at = (k: number): number => pow(all[0][k] * pow(all[1][k], 5) * all[2][k] * all[3][k], 1 / 8), c: P3 = [at(0), at(1), at(2)], grey = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
  return mixed(c, [grey, grey, grey], 0.1);
}
/** Puts what one sink holds into another whose paint has a picture on it: every corner at one place of the picture, tinted besides. */
export function pour(from: Sink, into: Sink, at: V2 | null, tint: P3 = [1, 1, 1]): void {
  const first = into.count;
  for (let i = 0; i < from.count; i++) {
    const p = i * 3;
    into.vertex([from.pos[p], from.pos[p + 1], from.pos[p + 2]], [from.nor[p], from.nor[p + 1], from.nor[p + 2]], at ?? [from.uv[i * 2], from.uv[i * 2 + 1]], [from.col[p] * tint[0], from.col[p + 1] * tint[1], from.col[p + 2] * tint[2]], [from.sway[p], from.sway[p + 1], from.sway[p + 2]]);
  }
  for (const i of from.idx) into.idx.push(first + i);
}
