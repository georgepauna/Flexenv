// What a rock bears. Which one bears what goes by its place alone and has a stream of its own, so that nothing stands
// otherwise for it. How it shows: veins and bands are cut into the skin along their edges, so that they are as plain on a
// rock of fifty triangles as on one of five thousand; the stone about them is stained; flints stand out of it in rows.
import type { P3 } from '../geom';
import { clamp, cos, sin, smooth, TAU } from '../maths';
import type { Buffers, Paint } from '../mesh/types';
import type { Shares } from '../model';
import { hash, roll2 } from '../rng';
import { LIGHT, rgb, shown } from '../surface/colour';
import { lump } from './field';
import type { Skin } from './skin';

export interface Ore {
  id: string;
  label: string;
  says: string;
  /** The stones it is found in, each with how much of it there is beside what else that stone bears. */
  in: Shares;
  color: string;
  varies: string;
  kind: Paint['kind'];
  /** The surface it has, if not that of the stone it lies in. */
  surface?: string;
  /** What its veins are filled with where they are not ore. */
  vein?: string;
  /** What the stone about it turns to. */
  stain?: string;
}
/** All a rock can bear. `Strewn.ore` counts from 1 in this order: what is added goes last. */
export const ORES: Ore[] = [
  { id: 'copper', label: 'Copper', says: 'A green vein, and green stains that run down the rock from it', in: [['granite', 1], ['slate', 1], ['redrock', 1]], color: '#1f8a68', varies: '#2c8f86', kind: 'matte', stain: '#4fa585' },
  { id: 'tin', label: 'Tin', says: 'Dark glittering seams in veins of white quartz', in: [['granite', 1], ['slate', 1]], color: '#63564d', varies: '#756355', kind: 'metal', surface: 'chitin', vein: '#ece7dc' },
  { id: 'iron', label: 'Iron', says: 'Bands of rust red along the beds of the rock', in: [['sandstone', 1], ['limestone', 1]], color: '#74301a', varies: '#8a4322', kind: 'matte', stain: '#a8562a' },
  { id: 'flint', label: 'Flint', says: 'Rows of black lumps', in: [['chalk', 1]], color: '#26282c', varies: '#35322f', kind: 'matte' },
];
/** The forms that bear any, and those shaped like them; and one in how many does. */
const BEARS = new Set(['boulder', 'crag', 'outcrop', 'tor']), ONE_IN = 6;
export const bears = (form: string): boolean => BEARS.has(form);
/** What a rock of the rules bears, by its plot and its number in it (`h`: `hash(seed, 'ore')`): 0 for nothing, else one more than its place in `ORES`. */
export function oreAt(h: number, px: number, pz: number, number: number, stone: string): number {
  const i = px * 4096 + number;
  if (roll2(h, i, pz) * ONE_IN >= 1) return 0;
  const much = ORES.map((o) => o.in.find(([s]) => s === stone)?.[1] ?? 0);
  let left = roll2(h + 1, i, pz) * much.reduce((s, v) => s + v, 0);
  for (let k = 0; k < much.length; k++) if (much[k] > 0 && (left -= much[k]) < 0) return k + 1;
  return 0;
}
export const oreOf = (id: string): Ore => {
  const it = ORES.find((o) => o.id === id);
  if (!it) throw new Error(`no ore "${id}": there are ${ORES.map((o) => o.id).join(', ')}`);
  return it;
};

/** A sheet through a rock: which way it faces, how far out it lies, half how thick it is, and how far it swells, beside metres. */
interface Sheet {
  n: P3;
  d: number;
  half: number;
  wave: number;
  salt: number;
}
/** How an ore lies in one rock, in the rock's own metres. */
export interface Lode {
  ore: Ore;
  sheets: Sheet[];
  /** Metres across it, as wide as it is deep, near enough. */
  big: number;
  seed: number;
}
export function lodeOf(id: string, form: string, variant: number, [X, H, Z]: P3): Lode {
  const ore = oreOf(id), seed = hash(variant, `${form}/${id}`), big = Math.sqrt(X * Z), roll = (i: number): number => roll2(seed, i, 0), turn = roll(0) * TAU;
  // (turned from one another, so that from wherever one stands one of them is seen across the face)
  const steep = (i: number, by: number, up: number, half: number): Sheet => {
    const a = turn + i * by + (roll(i * 4 + 1) - 0.5) * 0.5, s = Math.sqrt(1 - up * up);
    return { n: [cos(a) * s, up, sin(a) * s], d: H * 0.5 * up + (roll(i * 4 + 2) - 0.5) * 0.36 * big * s, half, wave: big, salt: i * 5.3 };
  };
  // (it dips a little, and swells no more than the rock is high, or the whole of a level top would lie in it)
  const level = (y: number, i: number, half: number): Sheet => {
    const a = turn + i, t = 0.11;
    return { n: [cos(a) * t, Math.sqrt(1 - t * t), sin(a) * t], d: H * y, half, wave: Math.min(big, H), salt: i * 5.3 };
  };
  let sheets: Sheet[];
  if (id === 'copper') sheets = [0, 1].map((i) => steep(i, 1.9, 0.5 + 0.24 * roll(i * 4 + 3), (0.011 * big + 0.012) * (i ? 0.7 : 1)));
  else if (id === 'tin') sheets = [0, 1].map((i) => steep(i, 1.3, 0.12 + 0.4 * roll(i * 4 + 3), (0.024 * big + 0.024) * (i ? 0.7 : 1)));
  else if (id === 'iron') sheets = [0.2, 0.46, 0.74].map((y, i) => level(y + (roll(i * 4 + 1) - 0.5) * 0.12, i, (0.032 * H + 0.012) * (0.6 + 0.8 * roll(i * 4 + 2))));
  else sheets = (H > 2.4 ? [0.18, 0.4, 0.62, 0.83] : [0.3, 0.68]).map((y, i) => level(y + (roll(i * 4 + 1) - 0.5) * 0.08, i, 0));
  return { ore, sheets, big, seed };
}
/** How far a place is from the middle of a sheet, which swells a little one way and the other. */
const off = ({ big }: Lode, { n, d, wave, salt }: Sheet, x: number, y: number, z: number): number => {
  const k = 1.7 / big, m = 6.3 / big;
  return n[0] * x + n[1] * y + n[2] * z - d + 0.075 * wave * lump(x * k + salt, y * k + 3.1, z * k + salt) + 0.02 * wave * lump(x * m + 1.7, y * m + salt, z * m + 5.9);
};
/** Half how thick it is there: it pinches and swells. */
const halfAt = ({ big }: Lode, { half, salt }: Sheet, x: number, y: number, z: number): number => {
  const k = 5 / big;
  return half * clamp(0.8 + 1.15 * lump(x * k + salt, y * k, z * k + 7.7), 0.12, 1.8);
};
/** How much of a vein is ore: now nearly all of it, now a thread. */
const seamAt = (l: Lode, s: Sheet, x: number, y: number, z: number): number => {
  const k = 10 / l.big;
  return clamp(0.3 + 1.1 * lump(x * k, y * k + s.salt, z * k + 1.3), 0.03, 0.8);
};
/** How much of its stain the stone has at a place, 0 to 1. */
export function stainAt(l: Lode, x: number, y: number, z: number): number {
  if (!l.ore.stain) return 0;
  const far = l.ore.id === 'copper' ? 0.26 : 0.13, k = 8 / l.big, patch = lump(x * k + 2.2, y * k * 0.16, z * k + 4.4), below = far * l.big, above = 0.04 * l.big;
  let much = 0;
  for (const s of l.sheets) {
    const f = off(l, s, x, y, z);
    much = Math.max(much, smooth(f < 0 ? below : above, 0, Math.abs(f)) * clamp(0.56 + 1.1 * patch, 0.1, 1));
  }
  return much;
}

/** What each triangle of a rock is of. */
export const STONE = 0, ORE = 1, VEIN = 2;
export interface Laced {
  skin: Skin;
  of: Uint8Array;
}
/**
 * The skin with the edges of its veins cut into it, and its lumps put on. `round`: how round a lump may be: 0 has eight sides, 1 twenty;
 * `few`: of a rock of few triangles, which is to have no more of them than its ore needs to be seen.
 */
export function laced(l: Lode, s: Skin, round: 0 | 1, few: boolean): Laced {
  const at = Array.from(s.at);
  let tri = Array.from(s.tri), of: number[] = new Array(tri.length / 3).fill(STONE);
  if (l.ore.id === 'flint') lumps(l, at, tri, of, round, few);
  else l.sheets.forEach((v, n) => {
    // at each corner how far it is from the sheet, and half how thick vein and ore are there. Between corners they are as the line
    // from one to the other has it: so the edges of a vein run straight through a triangle, and none through another
    const f: number[] = [], wide: number[] = [], seam: number[] = [], vein = !!l.ore.vein;
    for (let i = 0; i < at.length; i += 3) {
      const x = at[i], y = at[i + 1], z = at[i + 2], h = halfAt(l, v, x, y, z);
      f.push(off(l, v, x, y, z)), wide.push(h), seam.push(vein ? h * seamAt(l, v, x, y, z) : h);
    }
    const lines: { way: 1 | -1; by: number[]; bit: number }[] = [];
    if (vein) lines.push({ way: 1, by: wide, bit: 4 }, { way: -1, by: wide, bit: 8 });
    if (!vein || !few || !n) lines.push({ way: 1, by: seam, bit: 1 }, { way: -1, by: seam, bit: 2 });
    const had = new Map<number, number>(), to: number[] = [], toOf: number[] = [];
    const between = (a: number, b: number, A: number, B: number): number => {
      const key = a < b ? a * 2097152 + b : b * 2097152 + a;
      let i = had.get(key);
      if (i === undefined) {
        // (never so near a corner that a splinter would be left)
        const t = clamp(A / (A - B), 0.04, 0.96), add = (x: number[], p: number, q: number): void => void x.push(x[p] + (x[q] - x[p]) * t);
        had.set(key, (i = f.length)), add(f, a, b), add(wide, a, b), add(seam, a, b);
        for (let k = 0; k < 3; k++) add(at, a * 3 + k, b * 3 + k);
      }
      return i;
    };
    for (let t = 0; t < of.length; t++) {
      // cut from line to line in pieces with few corners, each on one side of every line
      let pieces: { ring: number[]; side: number }[] = [{ ring: [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], side: 0 }];
      for (const { way, by, bit } of lines) {
        const next: typeof pieces = [];
        for (const { ring, side } of pieces) {
          const v = ring.map((i) => by[i] - way * f[i]), into: number[] = [], out: number[] = [];
          for (let i = 0; i < ring.length; i++) {
            const j = i + 1 < ring.length ? i + 1 : 0;
            (v[i] > 0 ? into : out).push(ring[i]);
            if (v[i] > 0 !== v[j] > 0) {
              const m = between(ring[i], ring[j], v[i], v[j]);
              into.push(m), out.push(m);
            }
          }
          if (into.length) next.push({ ring: into, side: side | bit });
          if (out.length) next.push({ ring: out, side });
        }
        pieces = next;
      }
      for (const { ring, side } of pieces) {
        const is = (side & 3) === 3 ? ORE : (side & 12) === 12 && of[t] === STONE ? VEIN : of[t];
        for (let i = 1; i + 1 < ring.length; i++) to.push(ring[0], ring[i], ring[i + 1]), toOf.push(is);
      }
    }
    (tri = to), (of = toOf);
  });
  return { skin: { at: Float64Array.from(at), tri: Uint32Array.from(tri), near: s.near }, of: Uint8Array.from(of) };
}

const G = 1.618033988749895, BALL = Array.from([[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]], (p) => p.map((v) => v / 1.9021130325903071)), BALL_TRI = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
const GEM = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]], GEM_TRI = [0, 1, 2, 1, 3, 2, 3, 4, 2, 4, 0, 2, 1, 0, 5, 3, 1, 5, 4, 3, 5, 0, 4, 5];
/** Lumps in rows round the rock, where its beds come out of it: put on what skin it has, so that they sit on it at every level. */
function lumps(l: Lode, at: number[], tri: number[], of: number[], round: 0 | 1, few: boolean): void {
  const had = tri.length, ball = round ? BALL : GEM, sides = round ? BALL_TRI : GEM_TRI, { big, seed } = l, r0 = 0.045 + 0.013 * big, many = clamp(Math.round((3.4 * big) / (0.3 + 0.045 * big)), 8, 26);
  l.sheets.forEach((s, row) => {
    // where the skin goes through the bed: a piece of a line for each triangle
    const cut: number[] = [];
    for (let t = 0; t < had; t += 3) {
      const f = [0, 1, 2].map((k) => off(l, s, at[tri[t + k] * 3], at[tri[t + k] * 3 + 1], at[tri[t + k] * 3 + 2]));
      if (f[0] > 0 === f[1] > 0 && f[1] > 0 === f[2] > 0) continue;
      for (let k = 0; k < 3; k++) {
        const e = (k + 1) % 3, a = tri[t + k] * 3, b = tri[t + e] * 3, u = f[k] / (f[k] - f[e]);
        if (f[k] > 0 !== f[e] > 0) cut.push(at[a] + (at[b] - at[a]) * u, at[a + 1] + (at[b + 1] - at[a + 1]) * u, at[a + 2] + (at[b + 2] - at[a + 2]) * u);
      }
    }
    for (let i = 0; i < many; i++) {
      const own = row * 64 + i, roll = (k: number): number => roll2(seed + 1 + k, own, 0);
      if (roll(0) < 0.16 || (few && i % 2 === 1)) continue;
      // the farthest out that a line from its middle meets it
      const a = (TAU * (i + 0.7 * roll(1))) / many, c = cos(a), d = sin(a);
      let far = 0, y = 0;
      for (let q = 0; q < cut.length; q += 6) {
        const x0 = cut[q], z0 = cut[q + 2], dx = cut[q + 3] - x0, dz = cut[q + 5] - z0, D = dx * d - dz * c;
        if (Math.abs(D) < 1e-9) continue;
        const u = (z0 * c - x0 * d) / D, out = (x0 + dx * u) * c + (z0 + dz * u) * d;
        if (u >= 0 && u <= 1 && out > far) (far = out), (y = cut[q + 1] + (cut[q + 4] - cut[q + 1]) * u);
      }
      if (!far || y < r0) continue;
      const r = r0 * (0.65 + 0.7 * roll(2)), long = r * (1.05 + 0.75 * roll(3)), first = at.length / 3, X = (far - 0.15 * r) * c, Z = (far - 0.15 * r) * d;
      ball.forEach(([p, q, w], k) => {
        const b = 0.82 + 0.36 * roll2(seed + 7, own, k), e = p * long * b, h = q * r * 0.72 * b, o = w * r * 0.85 * b;
        at.push(X + o * c + e * d, y + h, Z + o * d - e * c);
      });
      for (let t = 0; t < sides.length; t += 3) tri.push(first + sides[t], first + sides[t + 1], first + sides[t + 2]), of.push(ORE);
    }
  });
}

const NAMES = ['stone', 'ore', 'vein'];
/**
 * A rock's buffers parted by what each triangle is of, the stone stained: in a look of flat faces each triangle as a whole. A tint only
 * ever darkens, so stained stone has for its paint the brighter of stone and stain, red, green and blue each by itself.
 */
export function parted(b: Buffers, { of }: Laced, l: Lode, on: Paint, facet: boolean): { parts: Record<string, Buffers>; paints: Record<string, Paint> } {
  const { ore } = l, parts: Record<string, Buffers> = {}, paints: Record<string, Paint> = {}, P = b.position, index = b.index!;
  const own = rgb(on.color), as = ore.stain ? rgb(ore.stain) : own, top = own.map((v, k) => Math.max(v, as[k])), plain = own.map((v, k) => LIGHT[v] / LIGHT[top[k]]), turned = as.map((v, k) => LIGHT[v] / LIGHT[top[k]] - plain[k]);
  const hex = (c: number[]): string => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join(''), paint: Paint = ore.stain ? { ...on, color: hex(top), ...(on.varies ? { varies: hex(rgb(on.varies).map((v, k) => clamp(Math.round(shown(LIGHT[v] / plain[k])), 0, 255))) } : {}) } : on;
  NAMES.forEach((name, kind) => {
    const from: number[] = [], index_: number[] = [], to = new Map<number, number>(), much: number[] = [];
    for (let t = 0; t < of.length; t++) if (of[t] === kind) {
      const [p, q, r] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]], flat = facet && !kind ? stainAt(l, (P[p * 3] + P[q * 3] + P[r * 3]) / 3, (P[p * 3 + 1] + P[q * 3 + 1] + P[r * 3 + 1]) / 3, (P[p * 3 + 2] + P[q * 3 + 2] + P[r * 3 + 2]) / 3) : 0;
      for (const v of [p, q, r]) {
        let i = to.get(v);
        if (i === undefined) to.set(v, (i = from.push(v) - 1)), much.push(kind ? 0 : facet ? flat : stainAt(l, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]));
        index_.push(i);
      }
    }
    if (!index_.length) return;
    const take = (f: Float32Array, per: number, by?: (i: number, k: number) => number): Float32Array => Float32Array.from({ length: from.length * per }, (_, o) => ((i, k) => f[from[i] * per + k] * (by ? by(i, k) : 1))((o / per) | 0, o % per));
    parts[name] = { position: take(P, 3), normal: take(b.normal, 3), color: take(b.color, 3, kind ? undefined : (i, k) => plain[k] + turned[k] * 0.9 * much[i]), uv: take(b.uv, 2), index: Uint32Array.from(index_) };
    paints[name] = kind === STONE ? paint : kind === VEIN ? { color: ore.vein!, kind: 'matte', surface: on.surface } : { color: ore.color, varies: ore.varies, kind: ore.kind, surface: ore.surface ?? on.surface };
  });
  return { parts, paints };
}
