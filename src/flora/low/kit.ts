// What every grower of this folder draws with: parts of a plant that grow together into one from level 1 up, colours as
// light, and the few shapes that `Sink` has not: a skin over rows of points, an egg, a bent blade, a rosette.
import type { P3, V2 } from '../../geom';
import type { Look } from '../../look';
import { clamp, cos, lerp, pow, sin, smooth, TAU } from '../../maths';
import { ball, cross, faceted, Sink, unit } from '../../mesh/build';
import type { Buffers, Mesh, Paint } from '../../mesh/types';
import { hash, hash2, roll2, stream, type Rng } from '../../rng';
import { HEART, PLAIN } from '../../surface';
import { seen } from '../seen';
import type { Species } from '../types';

/** A trunk of a radius as a look has it: up to `most` stouter than it is (0 to 1), and by no more than a hand, for one post stops a body in every look. */
export const stout = (r: number, most: number, chunk: number): number => r + Math.min(r * most, Math.max(0.08, r * 0.2)) * chunk;
/** The radius of that post: midway between the finest and the fattest. */
export const postOf = (r: number, most: number): number => stout(r, most, 0.45);
/** The height it is as thick at as what it stands for, metres: a body is stopped by the widest of a trunk between its ankles and its head, and what spreads does so towards the ground. */
export const MET = 0.6;
/** The turn from one leaf to the next that never comes round to the same place. */
export const GOLD = 2.399963229728653;
export const UP: P3 = [0, 1, 0];
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const between = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const long = (a: P3): number => Math.sqrt(dot(a, a));
export const apart = (a: P3, b: P3): number => long(add(a, b, -1));
/** The way out at a turn round the upright (as `rotation.y` turns +X), rising so much. */
export const way = (turn: number, rise = 0): P3 => [cos(turn) * cos(rise), sin(rise), -sin(turn) * cos(rise)];
/** A way turned about an axis of length 1. */
export function about(v: P3, axis: P3, angle: number): P3 {
  const c = cos(angle), s = sin(angle), k = cross(axis, v), d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}
/** Any way square to one. */
export const square = (v: P3): P3 => unit(Math.abs(v[1]) < 0.94 ? cross(v, UP) : cross(v, [0, 0, 1]));

// ---- colour ----------------------------------------------------------------------------------------------
const lights = new Map<string, P3>();
/** An sRGB colour as light. */
export function light(hex: string): P3 {
  let c = lights.get(hex);
  if (!c) lights.set(hex, (c = [1, 3, 5].map((k) => { const v = parseInt(hex.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4); }) as P3));
  return c;
}
const hexOf = (c: P3): string => '#' + c.map((v) => Math.round(clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * pow(v, 1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0')).join('');
/** A colour so far from one to another. */
export const blend = (a: string, b: string, t: number): string => hexOf(between(light(a), light(b), t));
/** The tint that makes paint `on` look like `c`. */
export const ratio = (c: string, on: string): P3 => {
  const a = light(c), b = light(on);
  return [a[0] / Math.max(b[0], 0.004), a[1] / Math.max(b[1], 0.004), a[2] / Math.max(b[2], 0.004)];
};
export const grey = (v: number): P3 => [v, v, v];
export const dyed = (a: P3, v: number): P3 => [a[0] * v, a[1] * v, a[2] * v];

// ---- parts -----------------------------------------------------------------------------------------------
type Year = NonNullable<Paint['turns']>;
interface PartPaint extends Paint {
  /** From level 1 up, when it is one with the leaves: how much of the whole it colours, season by season. Left out, it keeps its own summer colour by its tint. */
  share?: number;
}
/** Where the picture of a twig or a frond is plain: what has no picture of its own takes its colour there when all is one paint. */
export const STALK: V2 = [PLAIN[0], PLAIN[1]];
export class Kit {
  private parts: { name: string; sink: Sink; paint: PartPaint }[] = [];
  /** Leaves are pictures on cards; else they are shapes. */
  readonly drawn: boolean;
  /** How few and thick its shapes are, 0 to 1. */
  readonly chunk: number;
  readonly seed: number;
  readonly s: Species;
  readonly variant: number;
  readonly look: Look;
  readonly lod: 0 | 1 | 2;
  constructor(s: Species, variant: number, look: Look, lod: 0 | 1 | 2) {
    (this.s = s), (this.variant = variant), (this.look = look), (this.lod = lod);
    this.drawn = look.leaves === 'cards' || look.leaves === 'clumps', this.chunk = look.chunk, this.seed = hash(variant, s.id);
  }
  dice(what: string): Rng {
    return stream(this.seed, what);
  }
  /** One of three, by level. */
  at<T>(near: T, mid: T, far: T): T {
    return this.lod === 0 ? near : this.lod === 1 ? mid : far;
  }
  /** A number for a look: `fine` where every twig is drawn, `fat` where all is chunk. */
  by(fine: number, fat: number): number {
    return lerp(fine, fat, this.chunk);
  }
  /** Triangles so far. */
  get spent(): number {
    return this.parts.reduce((n, p) => n + p.sink.idx.length / 3, 0);
  }
  part(name: string, paint: PartPaint): Sink {
    const sink = new Sink();
    this.parts.push({ name, sink, paint });
    return sink;
  }
  /** The leaves' part: the species' colours through the year, and its picture where leaves are pictures. */
  leaves(more: Partial<PartPaint> = {}, picture = this.s.leaf): Sink {
    const [a, b, c, d] = this.s.leaves, turns = a === b && b === c && c === d ? undefined : this.s.leaves;
    return this.part('leaves', { color: b, varies: blend(b, a, 0.6), ...(turns ? { turns } : {}), kind: 'leaf', both: true, ...(this.drawn ? { picture } : {}), ...more });
  }
  /** The finished plant, drawn out by what little it is off the height and the reach it is said to have, so that no look or level is a different size. */
  mesh(to: { height: number; crown?: number; /** Its leaves are cards, from afar as large as boughs: it is measured by what their pictures cover, at every level alike, and that reaches so much of the way to the rim of a card. */ boughs?: number }): Mesh {
    trim(this.parts, to);
    // (a bush that drops its leaves keeps its wood apart one level on, or a hedge in January is bare as far as sixteen metres and green behind)
    const wood = this.lod === 1 && this.parts.some((p) => p.name === 'leaves' && p.paint.turns?.includes(null)) ? this.parts.filter((p) => WOOD.has(p.name)) : [];
    const parts = (this.lod ? [...wood.filter((p) => p.sink.idx.length), grown(this.parts, wood.length > 0)] : this.parts.filter((p) => p.sink.idx.length)).map(within);
    const groups = [{ name: this.s.id, layer: 'plant' as const, parts: Object.fromEntries(parts.map((p) => [p.name, this.look.facet && !p.paint.picture ? cut(p.sink.buffers(), this.seed) : p.sink.buffers()])) }];
    return { groups, paints: Object.fromEntries(parts.map(({ name, paint: { share: _, ...paint } }) => [name, paint])), triangles: parts.reduce((n, p) => n + p.sink.idx.length / 3, 0), lod: this.lod };
  }
}
/** Below this nothing is drawn: what goes deeper is cut off or flattened there. */
const UNDER = -0.06;
function trim(parts: { sink: Sink; paint: PartPaint }[], to: { height: number; crown?: number; boughs?: number }): void {
  const sinks = parts.map((p) => p.sink);
  let top = 0, wide = 0, low = Infinity;
  for (const s of sinks) {
    s.idx = s.idx.filter((_, i) => { const t = i - (i % 3); return s.pos[s.idx[t] * 3 + 1] > UNDER || s.pos[s.idx[t + 1] * 3 + 1] > UNDER || s.pos[s.idx[t + 2] * 3 + 1] > UNDER; });
    const see = (x: number, y: number, z: number): void => void ((top = Math.max(top, y)), (low = Math.min(low, y)), (wide = Math.max(wide, Math.sqrt(x * x + z * z))));
    const k = to.boughs;
    if (k) seen(s, (x, y, z) => see(x * k, y * k, z * k));
    else for (const q of s.idx) see(s.pos[q * 3], s.pos[q * 3 + 1], s.pos[q * 3 + 2]);
  }
  // (a far level has no stalks: its leaves come down to the ground)
  low = clamp(low, 0, top * 0.3);
  const ky = clamp(to.height / (top - low), 0.6, 1.8), kx = to.crown ? clamp(to.crown / wide, 0.6, 1.6) : 1, still = Math.min(0.3, to.height * 0.3);
  for (const s of sinks) for (let i = 0; i < s.pos.length; i += 3) {
    const y = Math.max(UNDER, s.pos[i + 1] > 0 ? (s.pos[i + 1] - low) * ky : s.pos[i + 1]), n = unit([s.nor[i] / kx, s.nor[i + 1] / ky, s.nor[i + 2] / kx]);
    (s.pos[i] *= kx), (s.pos[i + 1] = y), (s.pos[i + 2] *= kx), (s.nor[i] = n[0]), (s.nor[i + 1] = n[1]), (s.nor[i + 2] = n[2]);
    // (what touches the ground does not slide over it)
    s.sway[i] *= smooth(0, still, y), (s.sway[i + 1] *= smooth(0, still * 0.3, y));
  }
  // what is seen from both sides has its front where its light is
  for (const { sink: s, paint } of parts) if (paint.both) for (let t = 0; t < s.idx.length; t += 3) {
    const [a, b, c] = [s.idx[t], s.idx[t + 1], s.idx[t + 2]], p = (i: number, of: number[]): P3 => [of[i * 3], of[i * 3 + 1], of[i * 3 + 2]], f = cross(add(p(b, s.pos), p(a, s.pos), -1), add(p(c, s.pos), p(a, s.pos), -1));
    if (dot(f, add(add(p(a, s.nor), p(b, s.nor)), p(c, s.nor))) < 0) (s.idx[t + 1] = c), (s.idx[t + 2] = b);
  }
}
/** One tint for all seasons that leaves nothing lighter in red or in green than it is by itself in any of them, and no bluer beside its green. */
function darkest(own: string[], on: string[]): P3 {
  const [r, g] = [0, 1].map((k) => Math.min(...own.map((c, i) => ratio(c, on[i])[k])));
  return [r, g, Math.min(...own.map((c, i) => { const is = light(c), p = light(on[i]); return ((g * p[1]) / Math.max(is[1], 0.004)) * (is[2] / Math.max(p[2], 0.004)); }))];
}
const WOOD = new Set(['bark', 'twigs']);
/** Every part on the leaves' paint, but for the wood where that stands `apart`. A season the leaves are dropped in takes the colour of the twigs: a bare bush far off is a brown haze and not nothing (with a quarter of the leaves' own colour in it, it was a bush in leaf). */
function grown(parts: { name: string; sink: Sink; paint: PartPaint }[], apart: boolean): { name: string; sink: Sink; paint: PartPaint } {
  const main = parts.find((p) => p.name === 'leaves') ?? parts.find((p) => p.sink.idx.length)!, out = main.sink, stem = parts.find((p) => p.name === 'bark')?.paint.color ?? '#6b5a48';
  const leaf = (main.paint.turns ?? [0, 1, 2, 3].map(() => main.paint.color)).map((c) => c ?? blend(stem, main.paint.color, 0.05));
  // (flowers that are not out are leaves)
  const yearOf = (p: PartPaint): string[] => (p.turns ?? [p.color, p.color, p.color, p.color]).map((c, i) => c ?? (p.share ? leaf[i] : blend(stem, p.color, 0.05))), shared = parts.filter((p) => p.paint.share);
  // the paint is the whole bush's, flowers and all; where its flowers are drawn, each part is tinted back to its own colour, as near as one tint can be in every season
  const all = shared.reduce((y, p) => yearOf(p.paint).map((c, i) => blend(y[i], c, p.paint.share!)), leaf), back = (y: string[]): P3 => y.reduce((k, c, i) => add(k, ratio(c, all[i]), i === 1 ? 0.7 : 0.1), [0, 0, 0] as P3);
  const own = shared.some((p) => p.sink.idx.length) ? back(leaf) : ([1, 1, 1] as P3);
  for (let i = 0; i < out.col.length; i++) out.col[i] *= own[i % 3];
  for (const p of parts) {
    if (p === main || !p.sink.idx.length || (apart && WOOD.has(p.name))) continue;
    // (what lies at the plain spot of the leaves' picture does not turn with them: its tint is right in summer, and so all the year. Wood lies there also where the
    // leaves have no picture; flowers do not, which come and go. A dead frond has a picture itself and turns: it is too dark now and then, where a mean of the seasons made it violet in most of them. The dark heart of a hedge turns with its leaves, and lies beside that spot)
    const s = p.sink, first = out.count, plain = !p.paint.picture && (!!main.paint.picture || (main.paint.kind === 'leaf' && p.paint.share === undefined && !p.paint.turns)), year = yearOf(p.paint), k = p.paint.share === 0 ? own : plain ? ratio(year[1], all[1]) : p.paint.share === undefined ? darkest(year, all) : back(year);
    for (let i = 0; i < s.count; i++) out.vertex([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]], [s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]], plain ? p.paint.share === 0 && p.paint.turns ? [HEART[0], HEART[1]] : STALK : [s.uv[i * 2], s.uv[i * 2 + 1]], [s.col[i * 3] * k[0], s.col[i * 3 + 1] * k[1], s.col[i * 3 + 2] * k[2]], [s.sway[i * 3], s.sway[i * 3 + 1], s.sway[i * 3 + 2]]);
    for (const i of s.idx) out.idx.push(first + i);
  }
  const { turns: _, ...rest } = main.paint, turns = all.some((c) => c !== all[1]) ? { turns: all.map((c, i) => (apart && !main.paint.turns?.[i] ? null : c)) as Year } : {};
  return { name: main.name, sink: out, paint: { ...rest, color: all[1], ...turns, ...(parts.some((p) => p.paint.both && p.sink.idx.length) ? { both: true } : {}) } };
}
/** A part whose tints go far above 1 (pale stems on the paint of dark leaves) gets the brighter paint and the darker tints that come to the same: a tint that has to go into a byte, or into a file that allows none above 1, still can. */
function within(part: { name: string; sink: Sink; paint: PartPaint }): { name: string; sink: Sink; paint: PartPaint } {
  const { sink, paint } = part, all = [paint.color, paint.varies, ...(paint.turns ?? [])].filter((c) => c).map((c) => light(c!)), by = [0, 1, 2].map((k) => {
    let most = 1;
    for (let i = k; i < sink.col.length; i += 3) most = Math.max(most, sink.col[i]);
    return Math.max(1, Math.min(most, 1 / all.reduce((m, c) => Math.max(m, c[k]), 0.001)));
  }) as P3;
  if (Math.max(...by) < 1.3) return part;
  for (let i = 0; i < sink.col.length; i++) sink.col[i] /= by[i % 3];
  const raised = (c: string): string => { const l = light(c); return hexOf([l[0] * by[0], l[1] * by[1], l[2] * by[2]]); };
  return { ...part, paint: { ...paint, color: raised(paint.color), ...(paint.varies ? { varies: raised(paint.varies) } : {}), ...(paint.turns ? { turns: paint.turns.map((c) => c && raised(c)) as Year } : {}) } };
}
/** Flat facets of one colour each, no two quite the same. */
function cut(b: Buffers, seed: number): Buffers {
  const f = faceted(b);
  for (let t = 0; t < f.color.length; t += 9) {
    const v = 0.94 + 0.12 * roll2(seed, t, 7);
    for (let k = 0; k < 3; k++) f.color[t + k] = f.color[t + k + 3] = f.color[t + k + 6] = ((f.color[t + k] + f.color[t + k + 3] + f.color[t + k + 6]) / 3) * v;
  }
  return f;
}

// ---- shapes ----------------------------------------------------------------------------------------------
interface Skin {
  /** A row comes round to where it began (its last point is its first again). */
  round?: boolean;
  uv?: (row: number, i: number) => V2;
  tint?: (row: number, i: number) => P3;
  moves?: (row: number, i: number) => P3;
}
/** The normal of a sum of faces; a point that no face has a corner at looks up. */
const faced = (v: P3): P3 => (dot(v, v) > 1e-18 ? unit(v) : UP);
/** A skin over rows of points, as many in each: rows go up (or along), and along a row the points go anticlockwise as seen from the end the rows go to; the skin faces outward. */
export function skin(out: Sink, rows: P3[][], o: Skin = {}): void {
  const w = rows[0].length, first = out.count, n: P3[] = Array.from({ length: rows.length * w }, () => [0, 0, 0]), at = (i: number): P3 => rows[(i / w) | 0][i % w], tris: [number, number, number][] = [];
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < w; i++) for (const t of [[j * w + i, j * w + i + 1, (j + 1) * w + i], [j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i]] as [number, number, number][]) {
    const [a, b, c] = t.map(at), f = cross(add(b, a, -1), add(c, a, -1));
    if (dot(f, f) < 1e-16) continue;
    tris.push(t);
    for (const q of t) (n[q][0] += f[0]), (n[q][1] += f[1]), (n[q][2] += f[2]);
  }
  if (o.round) for (let j = 0; j < rows.length; j++) n[j * w] = n[j * w + w - 1] = add(n[j * w], n[j * w + w - 1]);
  // (a row that has drawn together to a point has one normal)
  for (let j = 0; j < rows.length; j++) if (w > 2 && apart(rows[j][0], rows[j][1]) + apart(rows[j][1], rows[j][2]) < 1e-6) {
    const all = n.slice(j * w, j * w + w).reduce((a, b) => add(a, b));
    for (let i = 0; i < w; i++) n[j * w + i] = all;
  }
  let v = 0;
  const along = rows.map((r, j) => (v += j ? apart(r[(w / 2) | 0], rows[j - 1][(w / 2) | 0]) : 0)), widest = rows.reduce((m, r) => Math.max(m, r.reduce((s, p, i) => s + (i ? apart(p, r[i - 1]) : 0), 0)), 0);
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < w; i++) out.vertex(rows[j][i], faced(n[j * w + i]), o.uv?.(j, i) ?? [(i / (w - 1)) * widest, along[j]], o.tint?.(j, i), o.moves?.(j, i));
  for (const [a, b, c] of tris) out.tri(first + a, first + b, first + c);
}
/** A round of points about a middle, in the plane square to the upright unless other ways are given; the last is the first again. */
export const hoop = (at: P3, n: number, r: (i: number, turn: number) => number, x: P3 = [1, 0, 0], y: P3 = [0, 0, -1]): P3[] => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((i % n) / n) * TAU, l = r(i % n, a);
  return add(add(at, x, cos(a) * l), y, sin(a) * l);
});
/** An egg: a ball cut `cuts` times, drawn out along three ways square to one another, each point put out by `lump` (1: not at all). */
export function mass(out: Sink, at: P3, x: P3, y: P3, z: P3, cuts: number, o: { lump?: (w: P3) => number; tint?: (p: P3, n: P3) => P3; moves?: (p: P3) => P3 } = {}): void {
  const { ways, faces } = ball(cuts), first = out.count, n = ways.map(() => [0, 0, 0] as P3), p = ways.map((w) => {
    const l = o.lump?.(w) ?? 1;
    return [at[0] + (x[0] * w[0] + y[0] * w[1] + z[0] * w[2]) * l, at[1] + (x[1] * w[0] + y[1] * w[1] + z[1] * w[2]) * l, at[2] + (x[2] * w[0] + y[2] * w[1] + z[2] * w[2]) * l] as P3;
  });
  for (const [a, b, c] of faces) {
    const f = cross(add(p[b], p[a], -1), add(p[c], p[a], -1));
    for (const q of [a, b, c]) (n[q][0] += f[0]), (n[q][1] += f[1]), (n[q][2] += f[2]);
  }
  p.forEach((v, i) => {
    const m = unit(n[i]);
    out.vertex(v, m, [v[0] + v[2], v[1]], o.tint?.(v, m), o.moves?.(v));
  });
  for (const [a, b, c] of faces) out.tri(first + a, first + b, first + c);
}
/** A button: a low cone of so many sides that looks `out`. A flower's head, a berry, a knot, seen from any distance. */
export function button(out: Sink, at: P3, face: P3, r: number, sides: number, high = 0.6, rim?: P3): void {
  const x = square(face), y = cross(face, x), top = out.vertex(add(at, face, r * high), face), first = out.count;
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, w = add(add([0, 0, 0], x, cos(a)), y, sin(a));
    out.vertex(add(at, w, r), unit(add(w, face, 0.6)), [0, 0], rim);
  }
  for (let i = 0; i < sides; i++) out.tri(top, first + i, first + ((i + 1) % sides));
}

/** A line that rises from a place and bends under its own weight, with the way across it at every point (level, so that a leaf along it lies flat). */
export interface Arc {
  line: P3[];
  side: P3[];
  /** The way out of its upper face. */
  up: P3[];
  /** How far along it each point is, metres. */
  gone: number[];
}
export interface Bent {
  at: P3;
  /** Its turn round the upright and how it rises from the foot, radians. */
  turn: number;
  rise: number;
  /** How far it has turned over by its tip, radians, and how late it does so (1 evenly, 2 mostly near the tip). */
  bend: number;
  late?: number;
  long: number;
  /** How far it swings aside by its tip. */
  veer?: number;
}
export function arc(b: Bent, n: number): Arc {
  // (walked in short steps whatever `n` is, so that a leaf of three points ends where the same leaf of ten does)
  const each = Math.ceil(24 / n), fine = each * n, line: P3[] = [], side: P3[] = [], up: P3[] = [], gone: number[] = [];
  let p = b.at;
  for (let i = 0; i <= fine; i++) {
    const t = i / fine, e = b.rise - b.bend * pow(t, b.late ?? 1), turn = b.turn + (b.veer ?? 0) * t * t, d = way(turn, e);
    if (i) p = add(p, d, b.long / fine);
    if (i % each) continue;
    const s = cross(way(turn), UP);
    line.push(p), side.push(s), up.push(cross(s, d)), gone.push(t * b.long);
  }
  return { line, side, up, gone };
}
/** A leaf along an arc: its two halves rise from the rib by `fold` (radians) or hang from it by `hang` (0 to 1 of the way down), and its picture, if it has one, runs from foot to tip. */
export interface Along {
  wide: (t: number) => number;
  fold?: (t: number) => number;
  hang?: (t: number) => number;
  /** Strips to each half: 2 lets the half itself bend; 0 is one flat strip with no rib. */
  strips?: 0 | 1 | 2;
  tint?: (t: number, off: number) => P3;
  moves?: (t: number) => P3;
  /** The stretch of the picture it takes, from foot to tip. */
  from?: number;
  to?: number;
}
export function leafAlong(out: Sink, a: Arc, o: Along): void {
  const strips = o.strips ?? 1, offs = strips === 2 ? [-1, -0.55, 0, 0.55, 1] : strips ? [-1, 0, 1] : [-1, 1], n = a.line.length - 1;
  const rows = a.line.map((p, i) => {
    const t = i / n, w = o.wide(t) / 2, f = o.fold?.(t) ?? 0, h = o.hang?.(t) ?? 0, d = unit(cross(a.up[i], a.side[i])), down = add([0, -1, 0], d, d[1]);
    return offs.map((k): P3 => {
      if (!k) return p;
      const m = Math.abs(k), s = add(add([0, 0, 0], a.side[i], cos(f) * (k < 0 ? -1 : 1)), a.up[i], sin(f)), q = unit(add(s, down, h * m * 1.6));
      return add(p, q, w * m);
    });
  });
  const lo = o.from ?? 0, hi = o.to ?? 1;
  skin(out, rows, { uv: (j, i) => [(offs[i] + 1) / 2, lo + ((hi - lo) * j) / n], tint: o.tint && ((j, i) => o.tint!(j / n, Math.abs(offs[i]))), moves: o.moves && ((j) => o.moves!(j / n)) });
}
/** A leaf along an arc as a shape and not a picture: a rib with a blade to each side cut into points, as a cartoonist draws a palm's. `cut` is how deep, 0 to 1. */
export function combAlong(out: Sink, a: Arc, teeth: number, o: Along & { cut: number }): void {
  const n = a.line.length - 1, first = out.count, idx = out.idx.length, at = (t: number, off: number, on = 0): P3 => {
    const x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), u = x - i, p = between(a.line[i], a.line[i + 1], u), s = between(a.side[i], a.side[i + 1], u), up = unit(between(a.up[i], a.up[i + 1], u)), d = unit(cross(up, s));
    if (!off) return add(p, d, on);
    const f = o.fold?.(t) ?? 0, h = o.hang?.(t) ?? 0, m = Math.abs(off), q = unit(add(add(add([0, 0, 0], s, cos(f) * (off < 0 ? -1 : 1)), up, sin(f)), add([0, -1, 0], d, d[1]), h * 1.3));
    return add(add(p, q, m), d, on);
  };
  const tint = (t: number, off: number) => o.tint?.(t, off), moves = (t: number) => o.moves?.(t);
  for (const k of [-1, 1]) {
    // (the web beside the rib, then a point to each tooth, leaning towards the tip)
    const put = (t: number, off: number, on: number): number => out.vertex(at(t, off * k, on), [0, 1, 0], [off, t], tint(t, Math.abs(off) / Math.max(o.wide(t) / 2, 1e-6)), moves(t));
    for (let q = 0; q < teeth; q++) {
      const t0 = q / teeth, t1 = (q + 1) / teeth, tm = (t0 + t1) / 2, w0 = o.wide(t0) / 2, w1 = o.wide(t1) / 2, inner = 1 - o.cut, step = a.gone[n] / teeth;
      const r0 = put(t0, 0, 0), r1 = put(t1, 0, 0), m0 = put(t0, w0 * inner, 0), m1 = put(t1, w1 * inner, 0), tip = put(tm, o.wide(tm) / 2, step * (0.3 + o.cut)), tri = (i: number, j: number, l: number) => (k > 0 ? out.tri(i, j, l) : out.tri(i, l, j));
      if (w0 > 1e-6) tri(r0, m0, r1);
      if (w1 > 1e-6) tri(m0, m1, r1);
      tri(m0, tip, m1);
    }
  }
  settle(out, first, idx);
}
/** Normals of what was put since `first`, from the triangles since `idx`: for shapes whose points were put before it was known how they lie. */
function settle(out: Sink, first: number, idx: number): void {
  const n: P3[] = Array.from({ length: out.count - first }, () => [0, 0, 0]), at = (i: number): P3 => [out.pos[i * 3], out.pos[i * 3 + 1], out.pos[i * 3 + 2]];
  for (let t = idx; t < out.idx.length; t += 3) {
    const q = [out.idx[t], out.idx[t + 1], out.idx[t + 2]], [a, b, c] = q.map(at), f = cross(add(b, a, -1), add(c, a, -1));
    for (const i of q) n[i - first] = add(n[i - first], f);
  }
  n.forEach((v, i) => faced(v).forEach((x, k) => (out.nor[(first + i) * 3 + k] = x)));
}
/** Leaves drawn in or out about an upright line until they reach just so far. */
export function reach(out: Sink, mid: P3, to: number, from = 0): void {
  let wide = 0;
  for (let i = from * 3; i < out.pos.length; i += 3) wide = Math.max(wide, Math.sqrt((out.pos[i] - mid[0]) * (out.pos[i] - mid[0]) + (out.pos[i + 2] - mid[2]) * (out.pos[i + 2] - mid[2])));
  for (let i = from * 3; i < out.pos.length; i += 3) (out.pos[i] = mid[0] + ((out.pos[i] - mid[0]) * to) / wide), (out.pos[i + 2] = mid[2] + ((out.pos[i + 2] - mid[2]) * to) / wide);
}
/** What a whorl of leaves is: `n` of them, from the youngest, which stands, to the oldest, which hangs. */
export interface Whorl {
  rise: [number, number];
  bend: [number, number];
  long: [number, number];
  late?: number;
}
interface OfWhorl {
  /** 0 the youngest, 1 the oldest. */
  age: number;
  bent: Omit<Bent, 'at'>;
  /** 0 to 1, its own. */
  roll: number;
}
export function whorl(seed: number, n: number, w: Whorl): OfWhorl[] {
  return Array.from({ length: n }, (_, i) => {
    const age = n > 1 ? i / (n - 1) : 0, r = (k: number) => hash2(seed, i, k) / 4294967296, on = (p: [number, number], loose: number) => lerp(p[0], p[1], age) + (r(3) - 0.5) * loose * (p[1] - p[0]);
    return { age, roll: r(9), bent: { turn: i * GOLD + (r(1) - 0.5) * 0.5, rise: on(w.rise, 0.12), bend: on(w.bend, 0.2), long: lerp(w.long[0], w.long[1], age) * (0.94 + 0.12 * r(2)), late: w.late, veer: (r(4) - 0.5) * 0.5 } };
  });
}
/** A stem or a limb far off, one flat triangle: `r` to either side at its foot, and nothing at its end; as light as is said at both. */
export function sliver(out: Sink, foot: P3, end: P3, r: number, light: readonly [number, number], moved: P3): void {
  const up = add(end, foot, -1), side = unit(cross(up, dot(up, up) - up[1] * up[1] > 0.04 * up[1] * up[1] ? UP : [0.7, 0, 0.7])), face = unit(cross(side, up)), first = out.count;
  out.vertex(add(foot, side, -r), face, [0, 0], grey(light[0]), [0, 0, moved[2]]), out.vertex(add(foot, side, r), face, [1, 0], grey(light[0]), [0, 0, moved[2]]), out.vertex(end, face, [0.5, 1], grey(light[1]), moved);
  out.tri(first, first + 1, first + 2);
}
/** A card for a picture: its foot at `at`, along `up`, its face turned to the side `out` is on and lit as if it faced there. Darker at the foot than at the tip, as a twig is that comes out of the shade. */
export function spray(out: Sink, at: P3, up: P3, side: P3, high: number, wide: number, normal: P3, foot: P3, tip: P3, still: P3, moved: P3, bend = 0): void {
  const face = cross(side, up), s: P3 = dot(face, normal) < 0 ? [-side[0], -side[1], -side[2]] : side, f = cross(s, up), rows = bend ? 2 : 1, first = out.count;
  for (let j = 0; j <= rows; j++) for (let i = 0; i < 2; i++) {
    const t = j / rows;
    out.vertex(add(add(add(at, s, (i - 0.5) * wide), up, t * high), f, bend * t * t), normal, [i, t], between(foot, tip, t), between(still, moved, t));
  }
  for (let j = 0; j < rows; j++) out.tri(first + j * 2, first + j * 2 + 1, first + j * 2 + 2), out.tri(first + j * 2 + 1, first + j * 2 + 3, first + j * 2 + 2);
}
