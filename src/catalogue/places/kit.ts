// What kinds of place are put together with: a direction of its own for each, lines and outlines that look as if nobody
// had drawn them, and water as it is in most countries. Everything is drawn from the stream it is handed.
import { alongLine, type Ring, type V2 } from '../../geom';
import { clamp, cos, len, lerp, sin, TAU } from '../../maths';
import type { Age, Form, Waters } from '../../model';
import type { Rng } from '../../rng';
import type { PlaceContext } from '../places';

/**
 * A place's own two ways: `u` across and `v` on, metres from its middle. What is laid out in them is the same composition
 * whichever way it is turned, and whichever hand it is of.
 */
export interface Lay {
  /** How far it is from the middle to the edge along each. */
  U: number;
  V: number;
  /** As far from the middle as this, either way, is outside whatever its shape. */
  out: number;
  at(u: number, v: number): V2;
  line(points: readonly V2[]): V2[];
  /** The other way round: a place of the map in the lay's own metres. */
  back(p: V2): V2;
}
/** Lays a place out: `long`, with `v` along its longer side; otherwise any way round. */
export function layOf(c: PlaceContext, long = false): Lay {
  const r = c.rng('lay'), [w, d] = c.size, flat = w > d * 1.2 ? 1 : d > w * 1.2 ? 0 : -1, a = long && flat >= 0 ? (flat * TAU) / 4 + (r.chance(0.5) ? TAU / 2 : 0) + r.range(-0.12, 0.12) : r() * TAU, hand = r.chance(0.5) ? 1 : -1, s = sin(a), k = cos(a);
  const reach = (x: number, z: number): number => Math.min(Math.abs(x) > 1e-9 ? w / 2 / Math.abs(x) : Infinity, Math.abs(z) > 1e-9 ? d / 2 / Math.abs(z) : Infinity), at = (u: number, v: number): V2 => [u * hand * k + v * s, -u * hand * s + v * k];
  return { U: reach(k, s), V: reach(s, k), out: len(w, d) / 2, at, line: (p) => p.map(([u, v]) => at(u, v)), back: ([x, z]) => [(x * k - z * s) * hand, x * s + z * k] };
}

/** A line drawn round through points. */
export const curve = (p: readonly V2[], n = 5): V2[] => p.flatMap((b, i) => {
  if (i === p.length - 1) return [[b[0], b[1]] as V2];
  const a = p[Math.max(0, i - 1)], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
  return Array.from({ length: n }, (_, k): V2 => {
    const t = k / n, w = [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
    return [a[0] * w[0] + b[0] * w[1] + c[0] * w[2] + d[0] * w[3], a[1] * w[0] + b[1] * w[1] + c[1] * w[2] + d[1] * w[3]];
  });
});
/** The points a line from one place to another turns at: so many, to one side and the other, each about `swing` metres off the straight. */
export function winding(r: Rng, a: V2, b: V2, bends: number, swing: number): V2[] {
  const n = Math.max(1, Math.round(bends)), dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1, side = r.chance(0.5) ? 1 : -1, out: V2[] = [a];
  for (let i = 0; i < n; i++) {
    const t = (i + 1 + r.range(-0.24, 0.24)) / (n + 1), q = swing * side * (i % 2 ? -1 : 1) * r.range(0.45, 1.25);
    out.push([lerp(a[0], b[0], t) - (dz / l) * q, lerp(a[1], b[1], t) + (dx / l) * q]);
  }
  return [...out, b];
}
/**
 * A river's way down a valley's: along the line, but winding to `swing` metres on both sides of it, about `long` metres from one loop to
 * the next. Its heading swings and not its place, as a river's does, so that it has loops and straights and not a wave.
 */
export function snake(r: Rng, line: readonly V2[], swing: number, long: number): V2[] {
  const total = lengthOf(line), step = Math.max(long / 13, total / 500), out: V2[] = [];
  let s = 0, off = 0, f = r() * TAU, bold = r.range(0.7, 1.3), fast = 1;
  for (let i = 0; i < 1600 && s < total; i++) {
    const p = along(line, s / total), a = along(line, (s - step) / total), b = along(line, (s + step) / total), dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1;
    out.push([p[0] - (dz / l) * off, p[1] + (dx / l) * off]);
    if (i % 7 === 0) (bold = lerp(bold, r.range(0.25, 1.55), 0.5)), (fast = r.range(0.7, 1.4));
    const way = clamp(bold * sin(f) - 0.75 * clamp(off / swing, -2, 2), -1.75, 1.75), ahead = cos(way);
    (s += step * Math.max(ahead, -0.2)), (off = clamp(off + step * sin(way), -swing * 1.2, swing * 1.2)), (f += (TAU / 16) * fast);
  }
  return [...out, line[line.length - 1]];
}
const lengthOf = (line: readonly V2[]): number => line.reduce((s, p, i) => (i ? s + len(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0);
/** The place so far along a line, 0 to 1. */
export function along(line: readonly V2[], t: number): V2 {
  const one = (i: number): number => len(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  let s = clamp(t) * lengthOf(line), i = 1;
  while (i < line.length - 1 && s > one(i)) s -= one(i++);
  const l = one(i), k = l > 0 ? Math.min(1, s / l) : 0;
  return [lerp(line[i - 1][0], line[i][0], k), lerp(line[i - 1][1], line[i][1], k)];
}
/**
 * As much of a line as stays `room` metres off another one that it comes to. A side valley is laid before the great one and
 * stops at the foot of its wall: the floor of a valley is graded from the ground along it, and would be let down by a hole there.
 */
export const shortOf = (line: readonly V2[], other: readonly V2[], room: number): V2[] => {
  const n = line.findIndex((p) => offLine(other, p) < room);
  return n < 0 ? [...line] : line.slice(0, Math.max(2, n));
};
/** The place of a line that is nearest to another. */
export function nearest(line: readonly V2[], p: V2): V2 {
  const { at, t } = alongLine(line, p[0], p[1]);
  return [lerp(line[at][0], line[at + 1][0], t), lerp(line[at][1], line[at + 1][1], t)];
}
/** How far a place is off a line. */
export const offLine = (line: readonly V2[], p: V2): number => alongLine(line, p[0], p[1]).far;

/** An outline round a place that goes in and out by `wild` of its radius in a few lobes; `long` times as long one way as the other, turned by `turn`. */
export function blob(r: Rng, at: V2, radius: number, wild = 0.2, o: { long?: number; turn?: number; points?: number } = {}): Ring {
  const n = o.points ?? 28, waves = [2, 3, 4, 5, 7].map((k) => [k, r.range(0.4, 1) / Math.sqrt(k), r() * TAU]), total = waves.reduce((s, [, a]) => s + a, 0), turn = o.turn ?? r() * TAU, l = Math.sqrt(o.long ?? 1), c = cos(turn), s = sin(turn);
  return Array.from({ length: n }, (_, i): V2 => {
    const a = (i / n) * TAU, q = radius * (1 + (wild * 1.7 * waves.reduce((t, [k, m, f]) => t + m * cos(k * a + f), 0)) / total), x = cos(a) * q * l, z = (sin(a) * q) / l;
    return [at[0] + x * c + z * s, at[1] - x * s + z * c];
  });
}
/** A line that goes on at both ends, as far as the country round a place is made. */
export const farther = (line: readonly V2[]): V2[] => {
  const n = line.length - 1, on = (a: V2, b: V2): V2 => {
    const k = 20000 / (len(a[0] - b[0], a[1] - b[1]) || 1);
    return [a[0] + (a[0] - b[0]) * k, a[1] + (a[1] - b[1]) * k];
  };
  return [on(line[0], line[1]), ...line, on(line[n], line[n - 1])];
};
/** The outline of a strip along a line, `half` metres to each side of it (or as many as are said at the share of its length). */
export function strip(line: readonly V2[], half: number | ((t: number) => number)): Ring {
  const n = line.length, left: V2[] = [], right: V2[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1, h = typeof half === 'number' ? half : half(i / (n - 1));
    left.push([p[0] - (dz / l) * h, p[1] + (dx / l) * h]), right.push([p[0] + (dz / l) * h, p[1] - (dx / l) * h]);
  });
  return [...left, ...right.reverse()];
}
/** What lies on one side of a line from side to side of a place, in a lay's own metres: at greater `v`, or less. The line goes on as far as the country round it does. */
export function landward(lay: Lay, shore: readonly V2[], to: 1 | -1 = 1): Ring {
  const far = lay.out * 9, a = shore[0], b = shore[shore.length - 1];
  return lay.line([[-far, a[1]], ...shore, [far, b[1]], [far, to * far], [-far, to * far]]);
}
/** Everything about some holes, as one outline: far out round them, and in to each along a slit, which leaves a way through whatever is laid in it. */
export function around(c: PlaceContext, ...holes: Ring[]): Ring {
  const far = Math.max(...c.size) * 4, side = (s: number): Ring => holes.filter((h) => (h[0][0] < 0 ? -1 : 1) === s).sort((a, b) => s * (a[0][1] - b[0][1])).flatMap((h): Ring => [[s * far, h[0][1]], ...h, h[0], [s * far, h[0][1]]]);
  return [[far, -far], ...side(1), [far, far], [-far, far], ...side(-1), [-far, -far]];
}
/** An arm that leaves a river at one share of its length and comes back to it at another, `off` metres to one side. */
export const armOf = (line: readonly V2[], from: number, to: number, off: number): V2[] => {
  const a = along(line, from), b = along(line, to), dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1;
  return curve([a, ...[0.25, 0.5, 0.75].map((t): V2 => {
    const p = along(line, lerp(from, to, t)), q = off * (t === 0.5 ? 1 : 0.8);
    return [p[0] - (dz / l) * q, p[1] + (dx / l) * q];
  }), b], 4);
};
/** Up to so many places, each at least `gap` from the others and where `ok` holds. */
export function apart(r: Rng, many: number, pick: () => V2, gap: number, ok: (p: V2) => boolean = () => true): V2[] {
  const out: V2[] = [];
  for (let t = 0; t < many * 30 && out.length < many; t++) {
    const p = pick();
    if (ok(p) && out.every((q) => len(p[0] - q[0], p[1] - q[1]) >= gap)) out.push(p);
  }
  return out;
}
/** Anywhere in the place, no nearer its edge than `in` of its lesser side. */
export const anywhere = (c: PlaceContext, r: Rng, inside = 0.08) => (): V2 => [r.range(-0.5, 0.5) * (c.size[0] - 2 * inside * c.least), r.range(-0.5, 0.5) * (c.size[1] - 2 * inside * c.least)];

/** Water of a country without a sea: streams in most valleys, a lake here and there. */
export const water = (more: Partial<Waters> = {}): Waters => ({ sea: false, rivers: 0.5, lakes: 0.4, said: [], held: [], of: 'water', clear: 4, tint: '#1d4a52', ...more });
/** The sea, by how warm the country is: clear and green over coral, grey in the north. */
export const seaIn = (c: PlaceContext, more: Partial<Waters> = {}): Waters => water({ sea: true, ...(c.climate.warmth > 21 ? { clear: 20, tint: '#0c5a74' } : c.climate.warmth > 13 ? { clear: 12, tint: '#134f70' } : { clear: 7, tint: '#1a4552' }), ...more });
/** Dry country that is not sand: where the sand lies deep there are none of these between, or it is a patchwork. */
export const notSand = ['semidesert', 'savanna', 'prairie', 'drywood', 'coldsteppe', 'heathland', 'grassland', 'sagebrush', 'thornland'];
/** Water with so much earth in it. */
export const brown = { clear: 0.8, tint: '#4d4128' };
/** A river that was said, in on one side and out on another. */
export const said = (id: string, line: V2[], width: number, depth?: number): Waters['said'][number] => ({ id, line, width, depth: depth ?? clamp(0.35 * Math.sqrt(width), 0.3, 8) });

/** What the weather did: the everyday case, to be said otherwise where it is. */
export const age = (water: number, more: Partial<Age> = {}): Age => ({ water, repose: 36, loose: 0.75, ice: 0, ...more });
export const rolls = (height: number, length: number, more: Partial<Extract<Form, { kind: 'rolls' }>> = {}): Form => ({ kind: 'rolls', height, length, crest: 0.2, rough: 0.45, warp: 0.4, ...more });
/** A hill as hills are: not a dome but two or three run together, longer one way than the other. */
export function hill(r: Rng, at: V2, radius: number, height: number, rough = 0.5): Form[] {
  const a = r() * TAU, n = r.int(2, 3);
  return Array.from({ length: n }, (_, i): Form => {
    const d = i ? radius * r.range(0.45, 0.8) * (i % 2 ? 1 : -1) : 0, b = a + r.range(-0.5, 0.5);
    return { kind: 'peak', at: [at[0] + sin(b) * d, at[1] + cos(b) * d], radius: radius * (i ? r.range(0.55, 0.85) : 1), height: height * (i ? r.range(0.45, 0.8) : 1), shape: 'dome', rough };
  });
}
