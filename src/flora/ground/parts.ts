// What everything that grows low is put together from: stalks, ribbons, petals and skins, and how the parts of a plant
// become one farther off. A plant's sizes and where each of its stalks stands are drawn before any look is asked for; a look
// that draws fewer of them draws the first ones, fatter, so it is the same plant.
import type { P3, Solid } from '../../geom';
import { clamp, cos, lerp, pow, sin, TAU } from '../../maths';
import { cross, faceted, Sink, unit } from '../../mesh/build';
import type { Buffers, Mesh, Paint } from '../../mesh/types';
import type { Look } from '../../look';
import { hash, stream, type Rng } from '../../rng';
import { registerGrower, registerSpecies } from '../registry';
import type { Plant, Species } from '../types';

// ---- colour ----------------------------------------------------------------------------------------------
/** Colours are kept among a species' numbers (`Species.p`), as 0xrrggbb. */
export const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
export const linear = (color: string | number): P3 => {
  const n = typeof color === 'number' ? color : parseInt(color.slice(1), 16);
  return [16, 8, 0].map((k) => {
    const v = ((n >> k) & 255) / 255;
    return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4);
  }) as P3;
};
export const mix = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const dim = (a: P3, k: number): P3 => [a[0] * k, a[1] * k, a[2] * k];
export const tone = (k: number): P3 => [k, k, k];
/** What to tint one paint by to show another. */
export const over = (color: P3, paint: P3): P3 => [color[0] / Math.max(paint[0], 0.004), color[1] / Math.max(paint[1], 0.004), color[2] / Math.max(paint[2], 0.004)];

// ---- wind ------------------------------------------------------------------------------------------------
/** How far wind moves what is so high up a stalk: all that hangs on one stalk asks the same `Give`, so nothing comes off it. */
export type Give = (y: number, flutter?: number) => P3;
export const give = (bend: number, high: number, phase: number): Give => (y, flutter = 0) => {
  const t = clamp(y / high, 0, 1.2);
  return [bend * t * t, y > 0 ? flutter : 0, phase];
};

// ---- points ----------------------------------------------------------------------------------------------
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const between = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Which way is out at a turn of `a`, leaning `up` from level, radians. */
export const way = (a: number, up = 0): P3 => [cos(a) * cos(up), sin(up), sin(a) * cos(up)];
/** Two ways across an axis and across one another, the second a quarter turn from the first as a skin goes round. */
export function across(axis: P3): [P3, P3] {
  const u = unit(cross(Math.abs(axis[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0], axis));
  return [u, cross(axis, u)];
}
/** The line of what bends as it grows, a metre long: it sets out `from` radians off upright and ends at `to`; past a quarter turn it hangs. `ease` over 1 keeps it straight for longer. */
function bent(from: number, to: number, n: number, ease: number): { out: number[]; up: number[]; top: number } {
  const out = [0], up = [0];
  let top = 0;
  for (let k = 0; k < n; k++) {
    const a = from + (to - from) * pow((k + 0.5) / n, ease);
    out.push(out[k] + sin(a) / n), up.push(up[k] + cos(a) / n), (top = Math.max(top, up[k + 1]));
  }
  return { out, up, top };
}
/** Such a line from a place, going out by `yaw`, `long` from end to end; or, with `high`, as long as it must be to stand that high. */
export function arc(at: P3, yaw: number, size: { long: number } | { high: number }, from: number, to: number, n: number, ease = 1): P3[] {
  const b = bent(from, to, n, ease), l = 'long' in size ? size.long : size.high / b.top;
  return b.out.map((x, i) => [at[0] + cos(yaw) * x * l, at[1] + b.up[i] * l, at[2] + sin(yaw) * x * l]);
}
export const sideOf = (yaw: number): P3 => [-sin(yaw), 0, cos(yaw)];
/** A place part of the way along a line, and the way the line goes there. */
export function along(line: readonly P3[], t: number): { at: P3; to: P3 } {
  const f = clamp(t) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(f));
  return { at: between(line[i], line[i + 1], f - i), to: unit(add(line[i + 1], line[i], -1)) };
}

/** One stalk of a plant: where its foot is, which way it leans and how high it stands. */
export interface Stalk {
  at: P3;
  yaw: number;
  high: number;
  /** 0 in the middle of the plant to 1 at its edge. */
  out: number;
  phase: number;
  /** Three numbers of its own, 0 to 1. */
  own: P3;
}
const halves = (i: number): number => {
  let v = 0;
  for (let f = 0.5; i > 0; i >>= 1, f /= 2) if (i & 1) v += f;
  return v;
};
/** `n` stalks in a round of radius `foot`. The first is the tallest and as high as the plant; however few are taken, from the first on, they fill the round. */
export function stalks(b: Bunch, n: number, foot: number, least: number, name = 'stalks'): Stalk[] {
  const r = b.dice(name), turn = r() * TAU;
  return Array.from({ length: n }, (_, i) => {
    const out = Math.sqrt(halves(i)), a = turn + i * 2.39996323, own: P3 = [r(), r(), r()], d = foot * out * lerp(0.85, 1.1, own[0]);
    return { at: [cos(a) * d, 0, sin(a) * d], yaw: a + (own[1] - 0.5) * (i ? 1.1 : 6), high: b.size.height * (i ? lerp(1, least, clamp(0.12 + 0.55 * own[2] + 0.4 * out)) : 1), out, phase: r(), own };
  });
}

// ---- shapes ----------------------------------------------------------------------------------------------
interface Strip {
  /** How wide it is at each point of its line; 0 closes it to a point. */
  wide: readonly number[];
  /** What of its picture's width each point of the line shows, about the middle; left out, all of it. Less at the foot than at the top opens out what is drawn as a bunch. */
  shows?: readonly number[];
  /** By how far along it is, 0 to 1. */
  tint: (t: number) => P3;
  give: Give;
  flutter?: number;
  /** How deep the crease down its middle is, beside half its width; 0 has none, and half the triangles. */
  fold?: number;
  /** How far its light is turned to the sky, 0 to 1: a blade among a hundred is lit as the ground is. */
  up?: number;
  /** Darker down the middle, or lighter: what the crease is tinted by beside the edges. */
  rib?: number;
}
/** A thin leaf along a line, its upper side the front. `u` goes across it 0 to 1 and `v` from its foot to its tip, so it can carry a picture. */
export function ribbon(k: Sink, line: readonly P3[], side: P3, o: Strip): void {
  const n = line.length - 1, first: number[] = [], count: number[] = [], fold = o.fold ?? 0, up = o.up ?? 0;
  for (let i = 0; i <= n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], t = i / n, half = (o.shows?.[i] ?? 1) / 2, face = unit(cross(side, add(b, a, -1))), w = o.wide[i] / 2, c = o.tint(t), m = o.give(line[i][1], (o.flutter ?? 0) * t);
    const lit = (s: number): P3 => unit([lerp(face[0] - side[0] * s * fold, 0, up), lerp(face[1] - side[1] * s * fold, 1, up), lerp(face[2] - side[2] * s * fold, 0, up)]);
    first.push(k.count);
    if (w <= 0) k.vertex(line[i], lit(0), [0.5, t], c, m);
    else {
      k.vertex(add(line[i], side, -w), lit(-1), [0.5 - half, t], c, m);
      if (fold) k.vertex(add(line[i], face, -w * fold), lit(0), [0.5, t], dim(c, o.rib ?? 1), m);
      k.vertex(add(line[i], side, w), lit(1), [0.5 + half, t], c, m);
    }
    count.push(k.count - first[i]);
  }
  for (let i = 0; i < n; i++) {
    const a = first[i], b = first[i + 1], ca = count[i], cb = count[i + 1];
    for (let j = 0; j + 1 < Math.max(ca, cb); j++) {
      if (ca > 1) k.tri(a + j, a + j + 1, cb > 1 ? b + j : b);
      if (cb > 1) k.tri(ca > 1 ? a + j + 1 : a, b + j + 1, b + j);
    }
  }
}
/** An upright piece of a card: from `u` to `v` of its picture, each [least, most], on a card so `wide` and `high` whose foot is `at`. */
export function panel(k: Sink, at: P3, side: P3, wide: number, high: number, u: readonly [number, number], v: readonly [number, number], tint: P3, g: Give, flutter = 0): void {
  const face = cross(side, [0, 1, 0]), n = unit([face[0] * 0.3, 1, face[2] * 0.3]), [a, b, c, d] = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => k.vertex(add(add(at, side, (u[i] - 0.5) * wide), [0, 1, 0], v[j] * high), n, [u[i], v[j]], tint, g(v[j] * high, flutter * v[j])));
  k.tri(a, b, c), k.tri(a, c, d);
}
interface Skin {
  give: Give;
  flutter?: number;
  /** By row and by place in the row, each 0 to 1. */
  tint: (t: number, u: number) => P3;
  /** The rows do not close to a ring: a sheet. */
  open?: boolean;
  /** Lay `uv` 0 to 1 over it, for a picture, in place of metres. */
  picture?: boolean;
  /** Its light turned to the sky, 0 to 1. */
  up?: number;
}
/** A skin over rows of points, from the foot on, each row going round as `across` does: whatever is round, of any section. A row whose points are all one place closes it. */
export function skin(k: Sink, rows: readonly (readonly P3[])[], o: Skin): void {
  const n = rows.length, m = rows[0].length, w = o.open ? m : m + 1, first = k.count, at = (i: number, j: number): P3 => rows[i][o.open ? clamp(j, 0, m - 1) : ((j % m) + m) % m];
  const middle = rows.map((r) => dim(r.reduce((a, p) => add(a, p), [0, 0, 0] as P3), 1 / m)), shut = rows.map((r) => r.every((p) => sq(p, r[0]) < 1e-12));
  let v = 0;
  for (let i = 0; i < n; i++) {
    if (i) v += Math.sqrt(sq(at(i, 0), at(i - 1, 0)));
    let u = 0;
    for (let j = 0; j < w; j++) {
      const p = at(i, j), lo = Math.max(0, i - 1), hi = Math.min(n - 1, i + 1);
      if (j) u += Math.sqrt(sq(p, at(i, j - 1)));
      let f = cross(add(at(i, j + 1), at(i, j - 1), -1), add(at(hi, j), at(lo, j), -1));
      if (shut[i]) f = i ? add(p, middle[i - 1], -1) : add(p, middle[1], -1);
      f = unit(f);
      if (o.up) f = unit([f[0] * (1 - o.up), lerp(f[1], 1, o.up), f[2] * (1 - o.up)]);
      k.vertex(p, f, o.picture ? [j / (w - 1), i / (n - 1)] : [u, v], o.tint(i / Math.max(1, n - 1), j / (w - 1)), o.give(p[1], o.flutter));
    }
  }
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < w; j++) {
    const a = first + i * w + j;
    if (!shut[i]) k.tri(a, a + 1, a + w);
    if (!shut[i + 1]) k.tri(a + 1, a + w + 1, a + w);
  }
}
const sq = (a: P3, b: P3): number => (a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]);
/** A round row about an axis; `r` may go by the turn. */
export const ring = (at: P3, axis: P3, r: number | ((a: number) => number), sides: number, turn = 0): P3[] => {
  const [u, v] = across(axis);
  return Array.from({ length: sides }, (_, j) => {
    const a = turn + (j / sides) * TAU, d = typeof r === 'number' ? r : r(a);
    return add(add(at, u, cos(a) * d), v, sin(a) * d);
  });
};
/** What is turned on a lathe: `profile` gives a radius and how far along the axis it is, foot first. */
export const lathe = (k: Sink, at: P3, axis: P3, profile: readonly (readonly [number, number])[], sides: number, o: Skin, turn = 0): void =>
  skin(k, profile.map(([r, y]) => ring(add(at, axis, y), axis, r, sides, turn)), o);
/** Rows round a line, each carried on from the last so that the pipe has no kink in it. The radius may go by the point and the turn; `twist` turns a row on, radians, and what is told by the turn turns with it. */
export function rows(line: readonly P3[], radius: (i: number, a: number) => number, sides: number, twist: (i: number) => number = () => 0): P3[][] {
  let u: P3 = [1, 0, 0];
  return line.map((p, i) => {
    const to = unit(add(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)], -1)), d = u[0] * to[0] + u[1] * to[1] + u[2] * to[2];
    u = Math.abs(d) > 0.999 ? across(to)[0] : unit(add(u, to, -d));
    const v = cross(to, u), on = twist(i);
    return Array.from({ length: sides }, (_, j) => {
      const a = (j / sides) * TAU, r = radius(i, a);
      return add(add(p, u, cos(a + on) * r), v, sin(a + on) * r);
    });
  });
}
/** A stalk of three sides or more along a line; its last width 0 closes it. */
export const stem = (k: Sink, line: readonly P3[], radii: readonly number[], sides: number, o: Skin): void => skin(k, rows(line, (i) => radii[i], sides), o);

export interface Petals {
  far: number;
  wide: number;
  /** How far they stand up from the plane across the axis, radians, and how much of that is lost by their tips. */
  cup: number;
  droop?: number;
  /** Where they begin, metres from the axis. */
  from?: number;
  turn?: number;
  /** How their ends are: a point, or cut off; and where along them they are broadest, 0 to 1. One triangle each is a wedge with its broad end out, or a spike. */
  end?: 'point' | 'blunt' | 'wedge' | 'spike';
  broadest?: number;
  tint: (t: number, i: number) => P3;
  give: Give;
  /** Their light turned to the sky, 0 to 1. */
  up?: number;
  /** Uneven, by this chance. */
  loose?: Rng;
}
/** Petals round an axis: two triangles each to a point, three cut off, one as a wedge or a spike. */
export function petals(k: Sink, at: P3, axis: P3, n: number, o: Petals): void {
  const [u, v] = across(axis), from = o.from ?? 0, end = o.end ?? 'point', belly = o.broadest ?? 0.6;
  for (let i = 0; i < n; i++) {
    const a = (o.turn ?? 0) + ((i + (o.loose ? (o.loose() - 0.5) * 0.6 : 0)) / n) * TAU, out = add(dim(u, cos(a)), v, sin(a)), side = cross(axis, out), far = o.far * (o.loose ? lerp(0.82, 1.05, o.loose()) : 1), high = (t: number): number => far * t * sin(o.cup - (o.droop ?? 0) * t);
    const p = (t: number, s: number): P3 => add(add(add(at, out, from + far * t * cos(o.cup - (o.droop ?? 0) * t)), axis, high(t)), side, (s * o.wide) / 2);
    const face = add(axis, out, -0.5 * sin(o.cup)), up = o.up ?? 0, lit = unit([face[0] * (1 - up), lerp(face[1], 1, up), face[2] * (1 - up)]), put = (t: number, s: number): number => {
      const q = p(t, s);
      return k.vertex(q, lit, [0.5 + s / 2, t], o.tint(t, i), o.give(q[1]));
    };
    // (`side` is the way a skin goes round, so the front is where the axis points)
    if (end === 'wedge') k.tri(put(0, 0), put(1, -1), put(1, 1));
    else if (end === 'spike') k.tri(put(0, -1), put(1, 0), put(0, 1));
    else {
      const b = put(0, 0), l = put(belly, -1), r = put(belly, 1);
      k.tri(b, l, r);
      if (end === 'point') k.tri(l, put(1, 0), r);
      else {
        const x = put(1, -0.62), y = put(1, 0.62);
        k.tri(l, x, r), k.tri(x, y, r);
      }
    }
  }
}
/** A low dome on an axis: the middle of a flower, a button, a cap seen from far off. */
export const dome = (k: Sink, at: P3, axis: P3, r: number, high: number, sides: number, rings: number, o: Skin): void =>
  lathe(k, at, axis, Array.from({ length: rings + 1 }, (_, i) => (i === rings ? [0, high] : [r * cos((i / rings) * (TAU / 4)), high * sin((i / rings) * (TAU / 4))]) as [number, number]), sides, o);

// ---- a plant put together --------------------------------------------------------------------------------
/** What takes the straw out of pictures that are drawn with ears and dead leaves in their own colour, or a card would be browner than the same plant in blades. */
const STRAW: Record<string, P3> = { drygrass: [0.9, 1.02, 1.22], wheat: [0.88, 1.02, 1.5], rice: [0.92, 1.02, 1.32], reed: [0.88, 1.03, 1.22], papyrus: [1, 0.92, 1.2] };
/** Pictures that are all blade: how light each is at its foot and at its tip beside white, as it is drawn. */
const BLADED: Record<string, readonly [number, number]> = { grass: [0.44, 0.74], drygrass: [0.5, 0.68], sedge: [0.47, 0.65], seagrass: [0.36, 0.67], wheat: [0.44, 0.6], rice: [0.41, 0.66], reed: [0.6, 0.66] };
/** The tint of a card by how far up it is. Pictures are drawn at a little over half of white, with their own shade at the foot; a card is given that light back, so that a tuft stands in the colour of its ground and is lighter only at its tips. */
export const printed = (leaf: string, inked = false) => (t: number): P3 => {
  const b = BLADED[leaf], k = inked ? 1.3 : 1;
  return dim(STRAW[leaf] ?? [1, 1, 1], b ? (lerp(0.88, 1.2, t) * k) / lerp(b[0], b[1], t) : lerp(1, 1.6, t) * k);
};
/** So many of what there are `many` of in the real, by how chunky a look is; never fewer than `least`. */
export const few = (many: number, least: number, chunk: number): number => Math.round(lerp(many, Math.min(many, least), chunk));
const WHITE = '#ffffff';
export class Bunch {
  private readonly parts: { name: string; paint: Paint; sink: Sink; smooth: boolean }[] = [];
  /** From level 1 up its parts are one, on the first one's paint, whose seasons all of it then follows; or, where a plant's colours have little to do with one another, on a white one that is there in the seasons it blooms. */
  whole: 'first' | 'white' = 'white';
  /** Wood of its own that stays when the leaves are down: what colour the whole of it then has. */
  bare?: string;
  readonly s: Species;
  readonly variant: number;
  readonly size: Plant;
  readonly look: Look;
  readonly lod: 0 | 1 | 2;
  constructor(s: Species, variant: number, size: Plant, look: Look, lod: 0 | 1 | 2) {
    (this.s = s), (this.variant = variant), (this.size = size), (this.look = look), (this.lod = lod);
  }
  get c(): number {
    return this.look.chunk;
  }
  /** Whether its look draws leaves as pictures at all, or as shapes. */
  get pictured(): boolean {
    return this.look.leaves === 'cards' || this.look.leaves === 'clumps';
  }
  /** Chance for one group of its decisions, the same in every look and at every level. */
  dice(name: string): Rng {
    return stream(hash(this.variant, this.s.id), name);
  }
  /** The sink for one paint. `smooth`: not cut into facets in a look that has them. */
  part(name: string, paint: Paint, smooth = false): Sink {
    const had = this.parts.find((p) => p.name === name);
    if (had) return had.sink;
    const sink = new Sink();
    this.parts.push({ name, paint, sink, smooth });
    return sink;
  }
  /** Its leaves, by the species' own colours through the year. */
  leaves(more: Partial<Paint> = {}, smooth = false): Sink {
    return this.part('leaves', { color: this.s.leaves[1], turns: this.s.leaves, kind: 'leaf', both: true, ...more }, smooth);
  }
  /** Its flowers: there only in the seasons `Species.p.blooms` says (1 spring, 4 autumn, 8 winter, added up, and always summer; left out, all the year). */
  heads(color: number, more: Partial<Paint> = {}): Sink {
    return this.part('heads', { color: hex(color), ...this.season(hex(color)), kind: 'leaf', both: true, ...more });
  }
  /** Its picture, on its leaves' paint; or for a flower, whose picture has its own green, on a white one that is there when it blooms, its petals tinted by whoever draws it. */
  card(white = false): Sink {
    return this.part('card', { ...(white ? { color: WHITE, varies: '#efe6d2', ...this.season(WHITE, '#bcd29c') } : { color: this.s.leaves[1], turns: this.s.leaves }), kind: 'leaf', both: true, picture: this.s.leaf });
  }
  /** What has not opened yet in spring is a green bud; what is over is gone. */
  private season(color: string, bud = this.s.leaves[0]): Pick<Paint, 'turns'> {
    const b = this.s.p.blooms;
    return b ? { turns: [b & 1 ? color : bud, color, b & 4 ? color : null, b & 8 ? color : null] } : {};
  }
  mesh(): Mesh {
    const parts: Record<string, Buffers> = {}, paints: Record<string, Paint> = {}, drawn = this.parts.filter((p) => p.sink.idx.length), alone = (p: Paint): boolean => !!p.picture || p.kind === 'glow' || p.kind === 'ice', put = (name: string, paint: Paint, b: Buffers, smooth: boolean): void => {
      const cut = this.look.facet && !smooth && !paint.picture ? faceted(b) : b;
      // (a thin leaf in facets is still lit from the sky, or half of them would be black)
      if (cut !== b && paint.both) for (let i = 0; i < cut.normal.length; i += 3) cut.normal.set(unit([cut.normal[i] * 0.6, cut.normal[i + 1] * 0.6 + 0.45, cut.normal[i + 2] * 0.6]), i);
      (parts[name] = cut), (paints[name] = paint);
    };
    const one = this.lod ? drawn.filter((p) => !alone(p.paint)) : [];
    if (one.length > 1 || (one.length && this.whole === 'white')) {
      const all = new Sink(), white = this.whole === 'white', base = white ? ([1, 1, 1] as P3) : linear(one[0].paint.color);
      for (const { paint, sink } of one) {
        const c = over(linear(paint.color), base), first = all.count;
        all.pos.push(...sink.pos), all.nor.push(...sink.nor), all.uv.push(...sink.uv), all.sway.push(...sink.sway);
        for (let i = 0; i < sink.col.length; i++) all.col.push(sink.col[i] * c[i % 3]);
        for (const i of sink.idx) all.idx.push(first + i);
      }
      put('plant', white ? { color: WHITE, varies: '#efe6d2', ...this.season(WHITE, '#bcd29c'), kind: one.some((p) => p.paint.kind === 'leaf') ? 'leaf' : 'matte', ...(one.some((p) => p.paint.both) ? { both: true } : {}) } : { ...one[0].paint, both: true, ...(this.bare && one[0].paint.turns ? { turns: one[0].paint.turns.map((t) => t ?? this.bare!) as Paint['turns'] } : {}) }, all.buffers(), one.every((p) => p.smooth));
    } else for (const p of one) put(p.name, p.paint, p.sink.buffers(), p.smooth);
    for (const p of drawn) if (!one.includes(p)) put(p.name, p.paint, p.sink.buffers(), p.smooth);
    return { groups: Object.keys(parts).length ? [{ name: this.s.id, layer: 'plant', parts }] : [], paints, triangles: Object.values(parts).reduce((n, b) => n + (b.index?.length ?? b.position.length / 3) / 3, 0), lod: this.lod };
  }
}
/** The whole plant on so many crossed cards: what stands in a crowd, from a step back. */
export function cards(b: Bunch, n: number, wide = 1.8): void {
  const k = b.card(), h = b.size.height, w = b.size.crown * wide;
  for (let i = 0; i < n; i++) ribbon(k, [[0, 0, 0], [0, h, 0]], sideOf(b.variant * 0.7 + (i * TAU) / 2 / n), { wide: [w, w], tint: printed(b.s.leaf, b.look.surface === 'ink'), give: give(b.s.p.bend * h, h, 0.3 + i * 0.3), up: 0.85 });
}
/** Registers what draws the plants of a form. `solids`: what stops a body, for the few that do. */
export function form(name: string, draw: (b: Bunch) => void, solids: (p: Plant, s: Species) => Solid[] = () => []): void {
  const plant = (s: Species, variant: number): Plant => {
    const height = stream(hash(variant, s.id), 'size').range(...s.height), p: Plant = { species: s.id, variant, height, trunk: (height * s.girth) / 2, crown: (height * s.spread) / 2, clear: height * s.clear, solids: [] };
    return { ...p, solids: solids(p, s) };
  };
  registerGrower(name, {
    plant,
    mesh(s, variant, o) {
      const b = new Bunch(s, variant, plant(s, variant), o.look, o.lod);
      draw(b);
      return b.mesh();
    },
  });
}
type Told = Pick<Species, 'id' | 'label' | 'says' | 'form' | 'height' | 'spread' | 'warmth' | 'rain' | 'damp' | 'leaves' | 'leaf' | 'p'> & Partial<Species>;
/** Registers species of a layer; what is left out is as it is for most of what grows low. */
export const grow = (layer: Species['layer'], ...list: Told[]): void => registerSpecies(...list.map((s) => ({ tags: [], layer, girth: 0.02, clear: 0, steep: 35, bark: 'bark', ...s })));
